import { Type } from "@nestjs/common";
import type { SchemaObject } from "@nestjs/swagger/dist/interfaces/open-api-spec.interface";
import type { PotEventStringType } from "@drizzle-schema/pot-event";
import { PotEventAccountingConfirmV1Dto } from "@src/pot/event/v1/dto/pot-event.accounting-confirm.v1.dto";
import { PotEventAccountingRequestV1Dto } from "@src/pot/event/v1/dto/pot-event.accounting-request.v1.dto";
import { PotEventArchiveV1Dto } from "@src/pot/event/v1/dto/pot-event.archive.v1.dto";
import { PotEventChatV1Dto } from "@src/pot/event/v1/dto/pot-event.chat.v1.dto";
import { PotEventCreateV1Dto } from "@src/pot/event/v1/dto/pot-event.create.v1.dto";
import { PotEventDepartureConfirmV1Dto } from "@src/pot/event/v1/dto/pot-event.departure-confirm.v1.dto";
import { PotEventPopoChatV1Dto } from "@src/pot/event/v1/dto/pot-event.popo-chat.v1.dto";
import { PotEventUserInV1Dto } from "@src/pot/event/v1/dto/pot-event.user-in.v1.dto";
import { PotEventUserKickV1Dto } from "@src/pot/event/v1/dto/pot-event.user-kick.v1.dto";
import { PotEventUserLeaveV1Dto } from "@src/pot/event/v1/dto/pot-event.user-leave.v1.dto";

const USER = "0b7e6a52-9b7e-4f0c-8a53-2f6b9d1c4e10";
const OTHER = "7c1d9f3e-2a44-4b8a-9c0e-5d2f8a6b1e22";

// A new event type does not compile until it is documented here.
export const POT_EVENTS: Record<
  PotEventStringType,
  { dto: Type; when: string; example: object }
> = {
  create_v1: {
    dto: PotEventCreateV1Dto,
    when: "팟 생성. WS 로는 보내지 않고 이벤트 조회 API 에만 나옵니다.",
    example: { created_by: USER },
  },
  chat_v1: {
    dto: PotEventChatV1Dto,
    when: "채팅 전송. 보낸 본인을 포함한 참여자 전원에게 보냅니다.",
    example: { from: USER, content: "안녕! 택시타자!" },
  },
  popo_chat_v1: {
    dto: PotEventPopoChatV1Dto,
    when: "서버 자동 안내 메시지(즉시 또는 예약 발송).",
    example: {
      popo_chat_type: "popo-departure-confirmed-v1",
      content: "출발 시간이 확정되었습니다.",
      action_btns: ["taxi-call-btn"],
    },
  },
  user_in_v1: {
    dto: PotEventUserInV1Dto,
    when: "팟 입장. 입장한 본인을 제외한 참여자에게 보냅니다.",
    example: { user_pk: USER },
  },
  user_leave_v1: {
    dto: PotEventUserLeaveV1Dto,
    when: "퇴장 또는 탈퇴. 남은 참여자에게 보냅니다. 방장이 바뀌면 host_changed_to 가 옵니다.",
    example: { user_pk: USER, host_changed_to: OTHER },
  },
  user_kick_v1: {
    dto: PotEventUserKickV1Dto,
    when: "강퇴. 남은 참여자와 강퇴된 사용자에게 보냅니다.",
    example: { host_user_pk: USER, kicked_user_pk: OTHER },
  },
  departure_confirm_v1: {
    dto: PotEventDepartureConfirmV1Dto,
    when: "방장의 출발 시간 확정. `user_pk` 는 확정 버튼을 누른 사용자입니다.",
    example: { user_pk: USER, departure_time: "2025-05-16T00:00:00.000Z" },
  },
  accounting_request_v1: {
    dto: PotEventAccountingRequestV1Dto,
    when: "정산 요청.",
    example: {
      request_user_pk: USER,
      requested_users_pk: [OTHER],
      total_cost: 14000,
      cost_per_user: 4600,
      bank_pk: "3f2a1c9d-6b5e-4d71-8a2f-1e0c9b7a5d34",
      bank_name: "우리",
      bank_account: "99999999999999",
    },
  },
  accounting_confirm_v1: {
    dto: PotEventAccountingConfirmV1Dto,
    when: "정산 확인. data 는 비어 있으므로 `GET /api/v1/pot/{potPk}/info` 로 다시 조회해야 합니다.",
    example: {},
  },
  archive_v1: {
    dto: PotEventArchiveV1Dto,
    when: "팟 해산(자동 해산 포함). 이후에는 채팅을 보낼 수 없습니다.",
    example: {},
  },
};

export const potEventSchemaName = (type: string) => `PotEvent_${type}`;

export const potEventSchema = (type: PotEventStringType): SchemaObject => ({
  type: "object",
  description: POT_EVENTS[type].when,
  example: potEventExample(type),
  required: ["pot_pk", "timestamp", "id", "event_type", "data"],
  properties: {
    pot_pk: { type: "string", format: "uuid" },
    timestamp: { type: "integer", description: "Unix 시간(초)" },
    id: {
      type: "integer",
      description: "0~10000 을 순환하므로 전역 고유값이 아닙니다.",
    },
    event_type: { type: "string", enum: [type] },
    data: { $ref: `#/components/schemas/${POT_EVENTS[type].dto.name}` },
  },
});

export const potEventExample = (type: PotEventStringType) => ({
  pot_pk: "bb148bd4-8ca6-4eb6-b645-864624049f79",
  timestamp: 1753367849,
  id: 0,
  event_type: type,
  data: POT_EVENTS[type].example,
});
