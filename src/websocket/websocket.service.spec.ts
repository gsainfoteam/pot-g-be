import { addMinutes, subMinutes } from "date-fns";
import { BaseResultDto } from "@src/global/dto/base-result.dto";
import { mock } from "../../test/support/mock";
import { WebsocketGateway } from "./websocket.gateway";
import { WebsocketService } from "./websocket.service";
import { customMessageParser } from "./websocket.utils";

describe("WebsocketService", () => {
  function setup() {
    const auth = mock<any>();
    const pots = mock<any>();
    const users = mock<any>();
    auth.validateAccessToken.mockResolvedValue({
      userId: "user",
      devicePk: "device",
      validUntil: addMinutes(new Date(), 60),
    });
    users.getUserProfileByPk.mockResolvedValue({ name: "Kim" });
    pots.saveChat.mockResolvedValue(BaseResultDto.OK);
    const service = new WebsocketService(auth, pots, users);
    const gateway = new WebsocketGateway(service);
    return { service, gateway, auth, pots, users };
  }

  function connect(service: WebsocketService) {
    const ws = { send: jest.fn(), close: jest.fn() };
    service.addClient(ws as never);
    const sent = () => ws.send.mock.calls.map(([data]) => JSON.parse(data));
    return { ws: ws as never, raw: ws, sent };
  }

  const authorize = (requestId: string) =>
    ({
      type: "authorization",
      request_id: requestId,
      body: { authorization: "token" },
    }) as never;
  const chat = {
    type: "send_chat",
    request_id: "chat-1",
    body: { pot_pk: "pot", message: "hi" },
  } as never;

  beforeEach(() => jest.useFakeTimers());
  afterEach(() => jest.useRealTimers());

  it("asks for authorization and drops silent clients", () => {
    const { service } = setup();
    const { raw, sent } = connect(service);
    expect(sent()[0].type).toBe("request_authorization");
    jest.advanceTimersByTime(35_000);
    expect(raw.close).toHaveBeenCalled();
  });

  it("authorizes, then runs what was waiting", async () => {
    const { service, gateway, pots } = setup();
    const { ws, raw, sent } = connect(service);
    const requestId = sent()[0].request_id;

    await gateway.sendChat(ws, chat);
    expect(pots.saveChat).not.toHaveBeenCalled();

    await service.authorization(ws, authorize(requestId));
    expect(pots.saveChat).toHaveBeenCalledWith(
      { potRoomPk: "pot", message: "hi" },
      "user",
      "Kim",
    );
    expect(sent().map((m) => m.type)).toEqual([
      "request_authorization",
      "authorization_res",
      "send_chat_res",
    ]);
    expect(service.getConnectedSessionStats()).toEqual({
      totalConnections: 1,
      authorizedConnections: 1,
      uniqueUsers: 1,
    });
    expect(service.findClientByUserId("user")).toHaveLength(1);

    // A second authorization is just acknowledged.
    await service.authorization(ws, authorize("again"));
    expect(sent().at(-1).type).toBe("authorization_res");

    service.onModuleDestroy();
    expect(raw.close).toHaveBeenCalled();
    service.deleteClient(ws);
    expect(service.getConnectedSessionStats().totalConnections).toBe(0);
  });

  it.each([
    ["an unknown request id", {}, "Unknown message"],
    ["a token without a user", { token: {} }, "Invalid access token"],
    ["a withdrawn user", { withdrawn: true }, "Withdrawn user"],
  ])("refuses %s", async (label, options: any, message) => {
    const { service, auth, users } = setup();
    const { ws, sent } = connect(service);
    if (options.token) auth.validateAccessToken.mockResolvedValue({});
    if (options.withdrawn) users.isWithdrawn.mockResolvedValue(true);
    const requestId = label.includes("request id")
      ? "wrong"
      : sent()[0].request_id;
    await expect(
      service.authorization(ws, authorize(requestId)),
    ).rejects.toThrow(message);
    expect(service.findClientByUserId("user")).toHaveLength(0);
  });

  it("asks again when the access token expires", async () => {
    const { service, auth } = setup();
    const { ws, sent } = connect(service);
    auth.validateAccessToken.mockResolvedValue({
      userId: "user",
      devicePk: "device",
      validUntil: subMinutes(new Date(), 1),
    });
    await service.authorization(ws, authorize(sent()[0].request_id));
    expect(service.checkIfValidClient(ws).needAuthorization).toBe(true);
    expect(sent().at(-1).type).toBe("request_authorization");
  });

  it("refuses a late authorization", async () => {
    const { service } = setup();
    const { ws, sent } = connect(service);
    const requestId = sent()[0].request_id;
    jest.setSystemTime(Date.now() + 31_000);
    await expect(
      service.authorization(ws, authorize(requestId)),
    ).rejects.toThrow("expired");
  });

  it("sends the failure reason back for a rejected chat", async () => {
    const { service, gateway, pots } = setup();
    const { ws, sent } = connect(service);
    await service.authorization(ws, authorize(sent()[0].request_id));
    pots.saveChat.mockResolvedValue(BaseResultDto.UserNotInPot);
    await gateway.sendChat(ws, chat);
    expect(sent().at(-1).body).toEqual({
      response_code: 400,
      result: "UserNotInPot",
    });
  });

  it("records an ack for a message it actually sent", async () => {
    const { service, gateway } = setup();
    const { ws, sent } = connect(service);
    const ack = { type: "pot_event_receive_res", request_id: "ev" } as never;

    await gateway.potEventReceiveAck(ws, ack);
    // The ack waited for authorization and names a message nobody sent.
    await expect(
      service.authorization(ws, authorize(sent()[0].request_id)),
    ).rejects.toThrow("Unknown message");
    const [client] = service.findClientByUserId("user");
    expect(
      client.findAckMessage("ev", "pot_event_receive_res"),
    ).toBeUndefined();
    client.sendMessage({
      type: "pot_event_receive",
      request_id: "ev",
    } as never);
    await gateway.potEventReceiveAck(ws, ack);
    expect(client.findAckMessage("ev", "pot_event_receive_res")).toBeDefined();
    expect(
      client.findAckMessage("ev", "pot_event_receive_res"),
    ).toBeUndefined();
  });

  it("queues messages and rejects unknown sockets at the gateway", async () => {
    const { service, gateway } = setup();
    const ws = { send: jest.fn(), close: jest.fn() } as never;
    await expect(gateway.sendChat(ws, chat)).rejects.toThrow("not found");
    await expect(gateway.potEventReceiveAck(ws, chat)).rejects.toThrow(
      "not found",
    );
    await expect(service.authorization(ws, authorize("x"))).rejects.toThrow(
      "not found",
    );
    gateway.handleConnection(ws);
    await gateway.authorization(
      ws,
      authorize(JSON.parse((ws as any).send.mock.calls[0][0]).request_id),
    );
    gateway.handleDisconnect(ws);
    expect(service.checkIfValidClient(ws)).toBeNull();
  });

  it("parses a raw frame into a gateway event", () => {
    expect(
      customMessageParser('{"type":"t","request_id":"r","body":1,"extra":2}'),
    ).toEqual({
      event: "t",
      data: { type: "t", request_id: "r", body: 1 },
    });
  });
});
