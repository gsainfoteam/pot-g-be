import { INestApplication, Type } from "@nestjs/common";
import { DocumentBuilder, OpenAPIObject, SwaggerModule } from "@nestjs/swagger";
import type { PotEventStringType } from "@drizzle-schema/pot-event";
import {
  POT_EVENTS,
  potEventSchema,
  potEventSchemaName,
} from "@src/docs/pot-event.schema";

const DESCRIPTION = `모바일 앱용 REST API. WebSocket 명세는 [/docs/ws](/docs/ws).

**공통**: 로그인·재발급·검색(discovery)·버전을 뺀 모든 API 는 인증이 필요합니다.

**인증**: 로그인으로 받은 access token(6시간)을 \`Authorization: Bearer\` 로 보냅니다. refresh token 은 30일입니다.

**업무 실패**: 팟·정산 API 는 실패해도 201 과 \`{"result": "PotFull"}\` 을 줍니다. \`result\` 를 꼭 확인하세요.

**HTTP 오류**: \`{"statusCode": 400, "message": "..."}\`. 입력 검증 실패는 \`message\` 가 \`Bad Request Exception\` 이고 필드별 상세는 없습니다.

**시간**: 응답 문자열은 \`+09:00\` ISO 8601, 이벤트 \`timestamp\` 는 Unix 초입니다. 단, 이벤트 \`departure_confirm_v1\` 의 \`data.departure_time\` 은 UTC(\`Z\`)입니다. 요청 시간에는 오프셋을 붙이세요.

## 팟 이벤트 규칙
- 팟에서 일어난 일은 이벤트로 쌓이고, 앱은 \`event_type\` 에 따라 그립니다.
- **한번 정한 \`event_type\` 과 \`data\` 스키마는 바꾸지 않습니다.** 바꿀 일이 있으면 새 버전(\`_v2\`)을 만들고 이전 버전도 계속 지원합니다.
- 채팅(\`chat_v1\`, \`popo_chat_v1\`)은 팟 상태를 바꾸지 않습니다.
- \`create_v1\` 은 팟마다 정확히 하나입니다. \`archive_v1\` 뒤에는 채팅을 보낼 수 없습니다.`;

export function createOpenApiDocument(
  app: INestApplication,
  include: Type[],
): OpenAPIObject {
  const document = SwaggerModule.createDocument(
    app,
    new DocumentBuilder()
      .setTitle("PotG API")
      .setDescription(DESCRIPTION)
      .setVersion("v1")
      .addBearerAuth()
      .build(),
    { include, extraModels: Object.values(POT_EVENTS).map((e) => e.dto) },
  );

  const schemas = (document.components.schemas ??= {});
  const types = Object.keys(POT_EVENTS) as PotEventStringType[];
  for (const type of types) {
    schemas[potEventSchemaName(type)] = potEventSchema(type);
  }
  const ref = (type: string) =>
    `#/components/schemas/${potEventSchemaName(type)}`;
  schemas["PotEventDto"] = {
    oneOf: types.map((type) => ({ $ref: ref(type) })),
    discriminator: {
      propertyName: "event_type",
      mapping: Object.fromEntries(types.map((type) => [type, ref(type)])),
    },
  };

  return document;
}
