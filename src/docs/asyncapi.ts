import type { OpenAPIObject } from "@nestjs/swagger";
import type { PotEventStringType } from "@drizzle-schema/pot-event";
import {
  POT_EVENTS,
  potEventExample,
  potEventSchema,
} from "@src/docs/pot-event.schema";

const REQUEST_ID = "9d7df3e3-bd4e-493f-8ed6-459d9af9bbd2";

const DESCRIPTION = `모바일 앱 기준입니다. **send** 는 앱이 보내고 **receive** 는 앱이 받습니다. 연결 주소는 \`/ws\`, 모든 메시지는 \`{type, request_id, body}\` 입니다. REST 명세는 [/docs](/docs).

## 메시지 형식
\`{type, request_id, body}\`. \`request_id\` 는 메시지를 먼저 보내는 쪽이 만드는 문자열입니다. 응답은 \`type\` 에 \`_res\` 가 붙고 \`request_id\` 가 같으며, \`body\` 는 \`{response_code, result}\` 입니다(\`response_code\` 는 HTTP 상태 코드와 같은 의미).

## 인증 방식
웹에서는 WebSocket 연결 요청에 토큰 헤더를 넣을 수 없어, 연결한 뒤 첫 메시지로 인증합니다. \`authorization\` 값은 REST 의 Bearer access token 입니다. 인증 전에 생긴 메시지는 대기했다가 인증 후 순서대로 처리하므로 재인증은 비동기로 해도 됩니다.

## 흐름
1. 연결하면 \`request_authorization\` 이 옵니다.
2. 30초 안에 같은 \`request_id\` 로 \`authorization\` 을 보냅니다. 35초에 연결이 끊깁니다.
3. \`authorization_res\` 를 받은 뒤 사용합니다. 그 전에 보낸 \`send_chat\` 은 인증 후 처리됩니다.
4. \`pot_event_receive\` 를 받으면 같은 \`request_id\` 로 \`pot_event_receive_res\` 를 보냅니다.

## 주의
- 같은 이벤트가 두 번 이상 올 수 있습니다. 중복을 거른 뒤 \`timestamp\` 순으로 정렬하세요.
- **오류 응답이 없습니다.** 토큰이 틀리거나, JSON 이 깨졌거나, \`type\` 을 모르거나, 서버 내부 오류가 나면 아무것도 오지 않습니다. 응답 타임아웃을 두세요.
- 입력 검증이 없습니다. \`send_chat\` 은 멱등하지 않으니 자동 재전송하지 마세요.
- 토큰이 틀리면 같은 \`request_id\` 로 재시도할 수 없습니다. 다시 연결하세요.
- 토큰 만료 후에는 앱이 다음 메시지를 보낼 때 \`request_authorization\` 이 옵니다. 그 메시지는 재인증 후 처리됩니다. 대기하던 메시지는 한 번만 처리되며, 이후 재인증에서 다시 실행되지 않습니다.
- 10초 안에 ACK 가 없으면 채팅·포포·입장·퇴장·강퇴는 푸시를 보냅니다. 예약 발송 포포 메시지만 예외적으로 포포만 푸시합니다.
- 인증 대기 중에 생긴 이벤트는 메모리에만 있어, 연결이 끊기면 푸시 없이 사라집니다.
- \`send_chat_res\` 와 내 채팅의 \`pot_event_receive\` 순서는 보장하지 않습니다.
- 서버는 ping 을 보내지 않습니다. 끊김 감지와 재연결은 앱이 합니다.

## 재연결 후 누락 복구
\`GET /api/v1/pot/{potPk}/events\` 를 \`starts_from\` 없이 호출하고, 이미 가진 이벤트가 나올 때까지 과거로 조회합니다. 중복은 \`pot_pk + id + timestamp\` 로 거릅니다. \`starts_from\` 은 초 단위라 같은 초의 이벤트가 경계에서 빠질 수 있으니, 가진 것 중 가장 오래된 timestamp 에 1 을 더해 겹치게 조회하세요. 같은 초 부근에 이벤트가 \`limit\` 개 이상 몰리면 같은 페이지가 반복되므로, 새 이벤트가 하나도 없으면 멈추세요. 이 경우 전부 복구하지 못할 수 있습니다.`;

const envelope = (type: string, body: object) => ({
  type: "object",
  required: ["type", "request_id", "body"],
  properties: {
    type: { type: "string", enum: [type] },
    request_id: { type: "string" },
    body,
  },
});

const object = (properties: Record<string, object>) => ({
  type: "object",
  required: Object.keys(properties),
  properties,
});

const message = (
  action: "send" | "receive",
  type: string,
  summary: string,
  body: object,
  example: object,
) => ({
  action,
  name: type,
  title: type,
  summary,
  payload: envelope(type, body),
  examples: [{ payload: { type, request_id: REQUEST_ID, body: example } }],
});

const response = (...results: string[]) =>
  object({
    response_code: {
      type: "integer",
      enum: results.length > 1 ? [200, 400] : [200],
    },
    result: { type: "string", enum: results },
  });

export function createAsyncApiDocument(openapi: OpenAPIObject) {
  const messages = {
    request_authorization: message(
      "receive",
      "request_authorization",
      "인증 요청",
      object({ authorization_until: { type: "string", format: "date-time" } }),
      { authorization_until: "2025-05-16T07:00:00.000Z" },
    ),
    authorization: message(
      "send",
      "authorization",
      "access token 전달. request_id 는 받은 값 그대로",
      object({ authorization: { type: "string" } }),
      { authorization: "eyJhbGciOiJSUzI1NiIsInR5cCI6IkpXVCJ9..." },
    ),
    authorization_res: message(
      "receive",
      "authorization_res",
      "인증 성공",
      response("OK"),
      { response_code: 200, result: "OK" },
    ),
    send_chat: message(
      "send",
      "send_chat",
      "채팅 전송. request_id 는 앱이 생성",
      object({
        pot_pk: { type: "string", format: "uuid" },
        message: { type: "string" },
      }),
      { pot_pk: potEventExample("chat_v1").pot_pk, message: "안녕하세요ㅎㅎ" },
    ),
    send_chat_res: message(
      "receive",
      "send_chat_res",
      "전송 결과. 200 OK 또는 400 과 사유",
      response("OK", "PotNotExist", "PotAlreadyClosed", "UserNotInPot"),
      { response_code: 200, result: "OK" },
    ),
    ...Object.fromEntries(
      (Object.keys(POT_EVENTS) as PotEventStringType[])
        // create_v1 is never pushed over WS
        .filter((type) => type !== "create_v1")
        .map((type) => [
          `pot_event_receive.${type}`,
          {
            ...message(
              "receive",
              "pot_event_receive",
              POT_EVENTS[type].when,
              potEventSchema(type),
              potEventExample(type),
            ),
            name: `pot_event_receive (${type})`,
            title: `pot_event_receive (${type})`,
          },
        ]),
    ),
    pot_event_receive_res: message(
      "send",
      "pot_event_receive_res",
      "수신 확인(ACK). request_id 는 받은 값 그대로, body 는 읽지 않음",
      { type: "object" },
      {},
    ),
  };

  const entries = Object.entries(messages);
  return {
    asyncapi: "3.0.0",
    info: { title: "PotG WebSocket", version: "v1", description: DESCRIPTION },
    channels: {
      ws: {
        address: "/ws",
        messages: Object.fromEntries(
          entries.map(([key, { name, title, summary, payload, examples }]) => [
            key,
            { name, title, summary, payload, examples },
          ]),
        ),
      },
    },
    operations: Object.fromEntries(
      entries.map(([key, { action, summary }]) => [
        key,
        {
          action,
          summary,
          channel: { $ref: "#/channels/ws" },
          messages: [{ $ref: `#/channels/ws/messages/${key}` }],
        },
      ]),
    ),
    // Only the event DTOs: REST-only OpenAPI keywords break the AsyncAPI viewer.
    components: {
      schemas: Object.fromEntries(
        Object.values(POT_EVENTS).map(({ dto }) => [
          dto.name,
          openapi.components.schemas[dto.name],
        ]),
      ),
    },
  };
}
