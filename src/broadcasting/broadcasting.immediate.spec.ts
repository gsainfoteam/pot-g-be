import { Logger } from "@nestjs/common";
import { mock } from "../../test/support/mock";
import { BroadcastingService } from "./broadcasting.service";

describe("BroadcastingService immediate delivery", () => {
  const device = (userFk: string, overrides = {}) => ({
    userFk,
    devicePk: `${userFk}-device`,
    deviceId: "d",
    fcmToken: `token-${userFk}`,
    chatPush: true,
    potInOutPush: true,
    ...overrides,
  });
  const event = (event_type: string, data: object = {}) =>
    ({
      pot_pk: "pot",
      timestamp: 1,
      id: 1,
      event_type,
      data: { content: "text", ...data },
    }) as never;

  function setup(devices = [device("a"), device("b")]) {
    const websocket = mock<any>();
    websocket.findClientByUserId.mockReturnValue([]);
    const fcm = mock<any>();
    fcm.sendBulkPushNotification.mockImplementation(async (m: any) => ({
      results: m.fcmTokens.map(() => ({ success: true })),
    }));
    const repository = mock<any>();
    repository.findFcmTokensByUserFks.mockImplementation(
      async (pks: string[]) => devices.filter((d) => pks.includes(d.userFk)),
    );
    const service = new BroadcastingService(websocket, fcm, repository);
    const pushes = () =>
      fcm.sendBulkPushNotification.mock.calls.map(([message]: any) => [
        message.title,
        message.fcmTokens,
      ]);
    return { service, websocket, fcm, pushes };
  }

  const client = (authorized: boolean, acked = false) => ({
    getIsAuthorized: () => authorized,
    getUserId: () => "a",
    sendMessage: jest.fn(),
    addMessageToQueue: jest.fn(),
    findAckMessage: jest.fn(() => (acked ? {} : undefined)),
    destroy: jest.fn(),
  });

  beforeEach(() => {
    jest.spyOn(Logger.prototype, "error").mockImplementation(() => undefined);
  });
  afterEach(() => {
    jest.useRealTimers();
    jest.restoreAllMocks();
  });

  it.each([
    ["chat_v1", {}, [["Pot: Kim", ["token-a", "token-b"]]]],
    ["popo_chat_v1", {}, [["Pot: 포포", ["token-a", "token-b"]]]],
    ["user_in_v1", {}, [["Pot: 입퇴장 알림", ["token-a", "token-b"]]]],
    ["user_leave_v1", { user_pk: "a" }, [["Pot: 입퇴장 알림", ["token-b"]]]],
    [
      "user_kick_v1",
      { kicked_user_pk: "a" },
      [
        ["Pot: 입퇴장 알림", ["token-b"]],
        ["Pot: 강퇴 알림", ["token-a"]],
      ],
    ],
    ["archive_v1", {}, []],
  ])("pushes %s to offline users", async (type, data, expected) => {
    const { service, pushes } = setup();
    await service.broadcastPotEvent(
      event(type, data),
      ["a", "b"],
      "Pot",
      "Kim",
    );
    expect(pushes()).toEqual(expected);
  });

  it("skips devices without a token or with the setting off", async () => {
    const { service, pushes } = setup([
      device("a", { fcmToken: "" }),
      device("b", { chatPush: false }),
      device("c", { chatPush: null }),
    ]);
    await service.broadcastPotEvent(event("chat_v1"), ["a", "b", "c", "d"]);
    expect(pushes()).toEqual([]);
  });

  it("queues for unauthorized sockets instead of pushing", async () => {
    const { service, websocket, pushes } = setup();
    const socket = client(false);
    websocket.findClientByUserId.mockReturnValue([socket]);
    await service.broadcastPotEvent(event("chat_v1"), ["a"]);
    expect(socket.addMessageToQueue).toHaveBeenCalled();
    expect(socket.sendMessage).not.toHaveBeenCalled();
    expect(pushes()).toEqual([]);
  });

  it.each([
    ["acknowledged", true, 0],
    ["not acknowledged", false, 1],
  ])("after a WS send that is %s", async (_, acked, pushCount) => {
    jest.useFakeTimers();
    const { service, websocket, fcm } = setup();
    const socket = client(true, acked);
    websocket.findClientByUserId.mockReturnValue([socket]);
    await service.broadcastPotEvent(event("chat_v1"), ["a"]);
    expect(socket.sendMessage).toHaveBeenCalled();
    await jest.advanceTimersByTimeAsync(10_000);
    expect(fcm.sendBulkPushNotification).toHaveBeenCalledTimes(pushCount);
  });

  it("runs the async broadcast later and logs its failure", async () => {
    jest.useFakeTimers();
    const { service, websocket } = setup();
    websocket.findClientByUserId.mockImplementation(() => {
      throw new Error("boom");
    });
    service.asyncBroadcastPotEvent(event("chat_v1"));
    await jest.runAllTimersAsync();
    expect(websocket.findClientByUserId).not.toHaveBeenCalled();

    service.asyncBroadcastPotEvent(event("chat_v1"), ["a"]);
    await jest.runAllTimersAsync();
    expect(Logger.prototype.error).toHaveBeenCalled();
  });

  it("disconnects every socket of a user", () => {
    const { service, websocket } = setup();
    const sockets = [client(true), client(true)];
    websocket.findClientByUserId.mockReturnValue(sockets);
    service.disconnectUser("a");
    sockets.forEach((s) => expect(s.destroy).toHaveBeenCalled());
  });
});
