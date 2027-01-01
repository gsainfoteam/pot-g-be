import { INestApplication } from "@nestjs/common";
import { WsAdapter } from "@nestjs/platform-ws";
import { Test } from "@nestjs/testing";
import Ajv from "ajv";
import addFormats from "ajv-formats";
import { WebSocket } from "ws";
import type { PotEventStringType } from "@drizzle-schema/pot-event";
import { createAsyncApiDocument } from "@src/docs/asyncapi";
import { createOpenApiDocument } from "@src/docs/openapi";
import { POT_EVENTS } from "@src/docs/pot-event.schema";
import { UserAuthService } from "@src/auth/user-auth.service";
import { UserRepository } from "@src/database/repository/user.repository";
import { BaseResultDto } from "@src/global/dto/base-result.dto";
import { PotEventFactory } from "@src/pot/event/pot-event";
import { PotService } from "@src/pot/pot.service";
import { WebsocketGateway } from "@src/websocket/websocket.gateway";
import { WebsocketService } from "@src/websocket/websocket.service";
import { customMessageParser } from "@src/websocket/websocket.utils";

const POT = "a1f4c8d2-5e6b-4a9c-b3d7-8f2e1c0a9b65";
const USER = "0b7e6a52-9b7e-4f0c-8a53-2f6b9d1c4e10";

// Raw rows as each event is stored, so that toDto() output is what gets checked.
const STORED: Record<PotEventStringType, object> = {
  create_v1: { createUserId: USER },
  chat_v1: { userPk: USER, message: "hi" },
  popo_chat_v1: {
    popoChatType: "popo-departure-confirmed-v1",
    message: "hi",
    formatArguments: {},
    actionBtns: ["taxi-call-btn"],
  },
  user_in_v1: { userPk: USER },
  user_leave_v1: { userPk: USER, host_changed_to: USER },
  user_kick_v1: { userPk: USER, kickedUserPk: USER },
  departure_confirm_v1: {
    userPk: USER,
    departureTime: "2027-01-01T09:00:00.000Z",
  },
  accounting_request_v1: {
    userPk: USER,
    senderUserId: [USER],
    total_cost: 2,
    cost_per_user: 1,
    bankPk: POT,
    bankName: "bank",
    bankAccount: "1",
  },
  accounting_confirm_v1: {},
  archive_v1: {},
};

describe("WebSocket contract (docs/asyncapi.json)", () => {
  let app: INestApplication;
  let url: string;
  let asyncapi: ReturnType<typeof createAsyncApiDocument>;

  // additionalProperties: false, so that undocumented fields fail too.
  const strict = (node: any): any => {
    if (Array.isArray(node)) return node.map(strict);
    if (!node || typeof node !== "object") return node;
    const copy = Object.fromEntries(
      Object.entries(node).map(([k, v]) => [k, strict(v)]),
    );
    if (copy.type === "object" && copy.properties) {
      copy.additionalProperties = false;
    }
    return copy;
  };

  const expectValid = (key: string, frame: unknown) => {
    const ajv = addFormats(new Ajv({ strict: false }));
    const validate = ajv.compile(
      strict({
        ...asyncapi.channels.ws.messages[key].payload,
        components: asyncapi.components,
      }),
    );
    validate(frame);
    expect({ key, errors: validate.errors }).toEqual({ key, errors: null });
  };

  beforeAll(async () => {
    const module = await Test.createTestingModule({
      providers: [
        WebsocketGateway,
        WebsocketService,
        {
          provide: UserAuthService,
          useValue: {
            validateAccessToken: async () => ({
              userId: USER,
              devicePk: POT,
              validUntil: new Date(Date.now() + 60_000),
            }),
          },
        },
        {
          provide: UserRepository,
          useValue: {
            isWithdrawn: async () => false,
            getUserProfileByPk: async () => ({ name: "name" }),
          },
        },
        {
          provide: PotService,
          useValue: {
            saveChat: async ({ message }: { message: string }) =>
              message === "fail"
                ? BaseResultDto.UserNotInPot
                : BaseResultDto.OK,
          },
        },
      ],
    }).compile();
    app = module.createNestApplication({ logger: false });
    const adapter = new WsAdapter(app);
    adapter.setMessageParser(customMessageParser);
    app.useWebSocketAdapter(adapter);
    await app.listen(0);
    url = `${(await app.getUrl()).replace("http", "ws").replace("[::1]", "localhost")}/ws`;
    asyncapi = createAsyncApiDocument(createOpenApiDocument(app, []));
  });

  afterAll(async () => {
    await app.close();
  });

  it("documented examples match their schemas", () => {
    for (const [key, message] of Object.entries(
      asyncapi.channels.ws.messages,
    )) {
      expectValid(key, message.examples[0].payload);
    }
  });

  it("frames exchanged with the gateway match", async () => {
    const socket = new WebSocket(url);
    const inbox: any[] = [];
    let wake = () => {};
    socket.on("message", (data) => {
      inbox.push(JSON.parse(data.toString()));
      wake();
    });
    const next = async () => {
      while (!inbox.length) await new Promise<void>((r) => (wake = r));
      return inbox.shift();
    };
    const send = (type: string, request_id: string, body: object) => {
      const frame = { type, request_id, body };
      expectValid(type, frame);
      socket.send(JSON.stringify(frame));
    };

    const request = await next();
    expectValid("request_authorization", request);
    send("authorization", request.request_id, { authorization: "token" });
    expectValid("authorization_res", await next());
    for (const message of ["hi", "fail"]) {
      send("send_chat", message, { pot_pk: POT, message });
      expectValid("send_chat_res", await next());
    }
    socket.close();
  });

  it("every stored pot event is sent as documented", () => {
    for (const type of Object.keys(POT_EVENTS) as PotEventStringType[]) {
      if (type === "create_v1") continue;
      const event = PotEventFactory.toModel({
        potFk: POT,
        timestamp: new Date(),
        id: 1,
        type,
        data: structuredClone(STORED[type]),
      });
      const frame = {
        type: "pot_event_receive",
        request_id: "id",
        body: {
          pot_pk: POT,
          timestamp: 1798794000,
          id: 1,
          event_type: type,
          data: event.toDto(),
        },
      };
      expectValid(
        `pot_event_receive.${type}`,
        JSON.parse(JSON.stringify(frame)),
      );
    }
  });
});
