import { existsSync, readFileSync } from "node:fs";
import { join } from "node:path";

// AppModule 을 import 하기 전에 도는 파일 (jest-e2e.json setupFiles)

const DEFAULT_E2E_DATABASE_URL =
  "postgresql://postgres:password@localhost:55433/potg_e2e";

// ConfigModule 은 현재 디렉터리의 .env 를 읽으므로, .env 가 없는 test/ 로 옮겨
// 개발자의 실제 IdP · FCM · Slack 값이 테스트로 들어오지 못하게 함
if (existsSync(join(__dirname, ".env"))) {
  throw new Error("test/.env must not exist: e2e must not load an env file.");
}
process.chdir(__dirname);

// 셸에서 export 한 값도 쓰지 않도록 .env-template 의 모든 키를 비움
const template = readFileSync(join(__dirname, "../.env-template"), "utf8");
for (const match of template.matchAll(/^#?\s*([A-Z][A-Z0-9_]*)=/gm)) {
  process.env[match[1]] = "";
}

// DATABASE_URL 이 아니라 전용 변수만 봄 (셸이나 .env 의 주소를 쓰지 않도록)
const databaseUrl = process.env.E2E_DATABASE_URL ?? DEFAULT_E2E_DATABASE_URL;
const { protocol, hostname, pathname, search } = new URL(databaseUrl);
// 테이블을 TRUNCATE 하므로 로컬 일회용 DB 가 아니면 시작하지 않음.
// pg 는 ?host= 값을 URL 의 호스트보다 우선하므로 쿼리 문자열도 받지 않음.
// socket: URL 은 pg 가 경로를 소켓 디렉터리로 읽으므로 postgres TCP URL 만 허용
if (
  !["postgres:", "postgresql:"].includes(protocol) ||
  !["localhost", "127.0.0.1", "[::1]"].includes(hostname) ||
  !pathname.endsWith("_e2e") ||
  search !== ""
) {
  throw new Error(
    "E2E_DATABASE_URL must point to a local database whose name ends with _e2e, without a query string.",
  );
}

Object.assign(process.env, {
  NODE_ENV: "test",
  DATABASE_URL: databaseUrl,
  // 잠금 대기 회귀가 생겨도 멈추지 않고 실패하게 함 (pg 가 읽음)
  PGOPTIONS: "-c lock_timeout=10000",
  // InfoteamIdpService 는 가짜로 바꾸지만, 혹시 빠져나가도 밖에 닿지 않는 주소
  IDP_URL: "http://127.0.0.1:9",
  IDP_CLIENT_ID: "e2e",
  IDP_CLIENT_SECRET: "e2e",
});
