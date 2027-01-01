import { INestApplication, UnauthorizedException } from "@nestjs/common";
import { Test } from "@nestjs/testing";
import { sql } from "drizzle-orm";
import { generateKeyPairSync } from "node:crypto";
import { SlackService } from "nestjs-slack";
// esModuleInterop 이 꺼져 있어 supertest(export =)는 이 형태로만 호출됨
// eslint-disable-next-line @typescript-eslint/no-require-imports
import request = require("supertest");
import { InfoteamIdpService } from "@lib/infoteam-idp";
import { AppModule } from "@src/app.module";
import { DatabaseService } from "@src/database/database.service";
import { BulkPushMessageDto } from "@src/fcm/dto/push-message.dto";
import { BulkFcmResult, FcmService } from "@src/fcm/fcm.service";
import { FofoSchedulerService } from "@src/fofo/fofo.scheduler.service";
import { configureApp } from "@src/global/app.config";
import { KeyPairService } from "@src/keypair/key-pair.service";

// token "fake-idp:<sub>" → IdP 사용자
class FakeInfoteamIdpService {
  async validateAccessToken(token: string) {
    const [prefix, sub] = token.split(":");
    if (prefix !== "fake-idp" || !sub) throw new UnauthorizedException();
    return { uuid: sub, name: sub, email: `${sub}@e2e.invalid` };
  }
}

export class FakeFcmService {
  readonly sent: BulkPushMessageDto[] = [];

  async sendBulkPushNotification(
    options: BulkPushMessageDto,
  ): Promise<BulkFcmResult> {
    this.sent.push(options);
    return {
      success: true,
      totalSent: options.fcmTokens.length,
      totalFailed: 0,
      results: options.fcmTokens.map(() => ({ success: true })),
    };
  }
}

export type E2eUser = { id: string; token: string; refreshToken: string };

export async function createE2eApp() {
  const fcm = new FakeFcmService();
  const slack = { sendText: jest.fn(async () => undefined) };

  // 알려진 버그 우회: 키가 없는 새 DB 에서는 부팅 때 두 JWT 전략이 동시에 키를
  // 만들어 유저 토큰 검증이 실패할 수 있음
  const keys = generateKeyPairSync("rsa", {
    modulusLength: 2048,
    publicKeyEncoding: { type: "spki", format: "pem" },
    privateKeyEncoding: { type: "pkcs8", format: "pem" },
  });

  const moduleRef = await Test.createTestingModule({ imports: [AppModule] })
    .overrideProvider(InfoteamIdpService)
    .useValue(new FakeInfoteamIdpService())
    .overrideProvider(FcmService)
    .useValue(fcm)
    .overrideProvider(SlackService)
    .useValue(slack)
    // cron 과 타이머가 결과를 흔들지 않게 끔. 예약 처리는 FofoService 를 직접 호출
    .overrideProvider(FofoSchedulerService)
    .useValue({})
    .overrideProvider(KeyPairService)
    .useValue({ getKeyPair: async () => keys })
    .compile();

  // 4xx 도 에러 로그로 남아 출력이 넘치므로 기본은 끔. 디버깅할 때 E2E_LOG=true
  const app: INestApplication = moduleRef.createNestApplication({
    logger: process.env.E2E_LOG === "true" ? ["error", "warn"] : false,
  });
  configureApp(app);
  await app.init();

  const db = app.get(DatabaseService).db;
  const http = () => request(app.getHttpServer());

  return {
    app,
    db,
    fcm,
    slack,
    http,
    get: async (path: string, user?: E2eUser) => {
      const req = http().get(path);
      if (user) req.auth(user.token, { type: "bearer" });
      return (await req.expect(200)).body;
    },
    post: async (path: string, user: E2eUser, body: object = {}) =>
      (
        await http()
          .post(path)
          .auth(user.token, { type: "bearer" })
          .send(body)
          .expect(201)
      ).body,
    login: async (name: string): Promise<E2eUser> => {
      const { body } = await http()
        .post("/api/v1/user/login")
        .send({ token: `fake-idp:${name}`, device_id: `device-${name}` })
        .expect(201);
      const info = await http()
        .get("/api/v1/user/info")
        .auth(body.access_token, { type: "bearer" })
        .expect(200);
      return {
        id: info.body.id,
        token: body.access_token,
        refreshToken: body.refresh_token,
      };
    },
    // 기준 데이터(은행 · 정류장 · 노선 · 포포 문구)는 남기고 나머지를 비움.
    // test/setup-env.ts 가 로컬 *_e2e DB 만 허용
    reset: () =>
      db.execute(sql`TRUNCATE "users", "pot_room", "device" CASCADE`),
    close: () => app.close(),
  };
}

export type E2eContext = Awaited<ReturnType<typeof createE2eApp>>;

// 예약 · 포포 메시지 · 푸시는 응답 뒤에 비동기로 처리됨
export async function waitFor<T>(
  read: () => Promise<T>,
  done: (value: T) => boolean,
): Promise<T> {
  for (let i = 0; i < 100; i++) {
    const value = await read();
    if (done(value)) return value;
    await new Promise((resolve) => setTimeout(resolve, 50));
  }
  throw new Error("Timed out waiting for the expected state");
}

// Date 만 앞당김. 타이머와 소켓은 실제대로 동작.
// 이벤트 순서는 timestamp 뿐이라 시계가 1ms 단위로 계속 흘러야 겹치지 않음 (advanceTimers)
export function travelTo(date: Date) {
  jest.useFakeTimers({
    now: date,
    advanceTimers: 1,
    doNotFake: [
      "hrtime",
      "nextTick",
      "performance",
      "queueMicrotask",
      "setImmediate",
      "clearImmediate",
      "setInterval",
      "clearInterval",
      "setTimeout",
      "clearTimeout",
    ],
  });
}
