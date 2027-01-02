# potg

## Description

[tbls](https://github.com/k1LoW/tbls)로 생성한 문서입니다. 직접 고치지 말고 `.tbls.yml`이나 `drizzle/schema/`를 고친 뒤 `bun run db:docs`로 다시 생성하세요.  
  
FK는 모두 `ON DELETE NO ACTION`입니다.  
  
서비스 로직으로 지키는 규칙:  
  
- 팟의 상태 변화는 `pot_event`에 순서대로 쌓고, 서버는 이 이벤트로 팟 상태를 다시 계산함  
- 팟에서 나가거나 강퇴되면 `user_pot_room` 행을 지움  
- 팟이 해산되면 `pot_room`과 그 팟의 `user_pot_room`이 `is_archived = true`가 되고 예약 메시지를 지움  
- 탈퇴하면 알림 설정 · 계좌 · 약관 동의 · 리프레시 토큰은 삭제하고, 기기는 로그아웃 처리하고, `users`는 `is_deleted = true`로 남기며 이름과 이메일을 비움  


## Tables

| Name | Columns | Comment | Type |
| ---- | ------- | ------- | ---- |
| [public.jwt_key_pair](public.jwt_key_pair.md) | 5 | JWT 서명 키 (RSA). 없으면 서버가 생성 | BASE TABLE |
| [public.users](public.users.md) | 7 | 앱 유저 | BASE TABLE |
| [public.pot_room](public.pot_room.md) | 11 | 팟 | BASE TABLE |
| [public.fofo_chat_msg](public.fofo_chat_msg.md) | 7 | 포포(자동 안내) 메시지 종류별 문구와 발송 정책. 어드민에서 수정 | BASE TABLE |
| [public.route](public.route.md) | 9 | 출발 · 도착 정류장으로 이루어진 노선. 어드민에서 추가 · 수정 | BASE TABLE |
| [public.user_alarm_setting](public.user_alarm_setting.md) | 8 | 기기별 푸시 알림 설정 | BASE TABLE |
| [public.fofo_chat_reservation](public.fofo_chat_reservation.md) | 7 | 예약된 포포 메시지. 취소하거나 전달 작업(fofo_chat_delivery)을 만들면 삭제. 전송 재시도는 전달 작업에서 함 | BASE TABLE |
| [public.bank](public.bank.md) | 5 | 은행 · 증권사 기준 데이터 (마이그레이션으로 입력) | BASE TABLE |
| [public.device](public.device.md) | 9 | 유저가 로그인한 기기 | BASE TABLE |
| [public.refresh_token](public.refresh_token.md) | 6 | 리프레시 토큰. 만료된 행은 매달 1일 스케줄러가 삭제 | BASE TABLE |
| [public.stops](public.stops.md) | 7 | 정류장 (마이그레이션으로 입력) | BASE TABLE |
| [public.app_version](public.app_version.md) | 4 | 앱의 최소 · 최신 버전 | BASE TABLE |
| [public.user_bank](public.user_bank.md) | 3 | 정산받을 계좌 | BASE TABLE |
| [public.user_pot_room](public.user_pot_room.md) | 4 | 팟 참여 행. 퇴장 · 강퇴하면 삭제하고, 해산하면 is_archived = true 로 남김 | BASE TABLE |
| [public.user_consent](public.user_consent.md) | 4 | 유저가 동의한 약관 | BASE TABLE |
| [public.pot_event](public.pot_event.md) | 5 | 팟에서 일어난 일 (생성, 채팅, 입장, 퇴장, 출발 확정, 정산 등). 채팅 내역도 여기에 저장 | BASE TABLE |
| [public.report](public.report.md) | 7 | 팟 안에서 한 유저 신고 | BASE TABLE |
| [public.admin_account](public.admin_account.md) | 5 | 어드민 페이지에 로그인할 수 있는 이메일 목록. 앱 유저(users)와 관계없음 | BASE TABLE |
| [public.admin_chat_view_log](public.admin_chat_view_log.md) | 4 | 어드민이 팟 채팅을 열람한 기록 | BASE TABLE |
| [public.fofo_chat_delivery](public.fofo_chat_delivery.md) | 11 | 예약 메시지의 전송 작업. 이벤트와 같은 트랜잭션에 저장해 실패하면 재시도하고, 모두 전송하면 삭제 | BASE TABLE |
| [public.admin_audit_log](public.admin_audit_log.md) | 10 | 관리자 로그인 시도와 관리자 변경 작업의 감사 이력 | BASE TABLE |

## Stored procedures and functions

| Name | ReturnType | Arguments | Type |
| ---- | ------- | ------- | ---- |
| public.uuid_nil | uuid |  | FUNCTION |
| public.uuid_ns_dns | uuid |  | FUNCTION |
| public.uuid_ns_url | uuid |  | FUNCTION |
| public.uuid_ns_oid | uuid |  | FUNCTION |
| public.uuid_ns_x500 | uuid |  | FUNCTION |
| public.uuid_generate_v1 | uuid |  | FUNCTION |
| public.uuid_generate_v1mc | uuid |  | FUNCTION |
| public.uuid_generate_v3 | uuid | namespace uuid, name text | FUNCTION |
| public.uuid_generate_v4 | uuid |  | FUNCTION |
| public.uuid_generate_v5 | uuid | namespace uuid, name text | FUNCTION |

## Enums

| Name | Values |
| ---- | ------- |
| public.admin_account_role | admin, superadmin |
| public.admin_audit_log_action | admin_create, admin_delete, admin_role_update, app_version_update, fofo_message_update, login, pot_archive_zero_target, route_create, route_deleted_update, route_update, stop_create, stop_update |
| public.admin_audit_log_result | failure, success |
| public.admin_audit_log_target_type | admin_account, app_version, fofo_message, pot, route, stop |
| public.popo_action_btn_type | accounting-info-check-btn, accounting-process-btn, accounting-request-btn, delay-check-btn, departure-confirm-btn, taxi-call-btn |
| public.popo_chat_type | fofo-delay-check-request-v1, popo-accounting-reminder-v1, popo-accounting-request-v1, popo-auto-archive-accounting-fin-v1, popo-auto-archive-no-departure-confirm-v1, popo-auto-archive-v1, popo-departure-confirm-request-v1, popo-departure-confirmed-v1, popo-reminder-taxi-call-v1 |
| public.pot_event_type | accounting_confirm_v1, accounting_request_v1, archive_v1, chat_v1, create_v1, departure_confirm_v1, popo_chat_v1, user_in_v1, user_kick_v1, user_leave_v1 |

## Relations

```mermaid
erDiagram

"public.pot_room" }o--|| "public.route" : ""
"public.route" }o--|| "public.stops" : ""
"public.route" }o--|| "public.stops" : ""
"public.user_alarm_setting" }o--|| "public.device" : ""
"public.fofo_chat_reservation" }o--|| "public.pot_room" : ""
"public.fofo_chat_reservation" }o--|| "public.fofo_chat_msg" : ""
"public.device" }o--|| "public.users" : ""
"public.user_bank" }o--|| "public.users" : ""
"public.user_bank" }o--|| "public.bank" : ""
"public.user_pot_room" }o--|| "public.users" : ""
"public.user_pot_room" }o--|| "public.pot_room" : ""
"public.user_consent" }o--|| "public.users" : ""
"public.pot_event" }o--|| "public.pot_room" : ""
"public.report" }o--|| "public.users" : ""
"public.report" }o--|| "public.users" : ""
"public.report" }o--|| "public.pot_room" : ""
"public.admin_chat_view_log" }o--|| "public.pot_room" : ""
"public.fofo_chat_delivery" }o--|| "public.pot_room" : ""

"public.jwt_key_pair" {
  uuid *pk
  text public_key
  text private_key
  timestamp_with_time_zone created_at
  timestamp_with_time_zone updated_at
}
"public.users" {
  uuid *pk
  boolean is_deleted
  varchar_64_ idp_sub
  varchar_32_ name
  varchar_64_ email
  timestamp_with_time_zone created_at
  timestamp_with_time_zone updated_at
}
"public.pot_room" {
  uuid *pk
  uuid route_fk FK
  boolean is_archived
  boolean is_deleted
  boolean is_departure_confirmed
  smallint max_capacity
  timestamp_with_time_zone starts_at
  timestamp_with_time_zone ends_at
  timestamp_with_time_zone created_at
  timestamp_with_time_zone updated_at
  varchar_64_ name
}
"public.fofo_chat_msg" {
  popo_chat_type type
  popo_action_btn_type__ action_btns
  timestamp_with_time_zone created_at
  timestamp_with_time_zone updated_at
  text message
  boolean enabled
  integer offset_minutes
}
"public.route" {
  uuid *pk
  timestamp_with_time_zone created_at
  timestamp_with_time_zone updated_at
  uuid from_stop_fk FK
  uuid to_stop_fk FK
  varchar_64_ short_name_kor
  varchar_64_ short_name_eng
  boolean is_deleted
  boolean delay_check_enabled
}
"public.user_alarm_setting" {
  uuid *pk
  uuid device_fk FK
  boolean any_push
  boolean chat_push
  boolean marketing_push
  boolean pot_in_out_push
  timestamp_with_time_zone created_at
  timestamp_with_time_zone updated_at
}
"public.fofo_chat_reservation" {
  uuid *pk
  uuid pot_fk FK
  popo_chat_type fofo_chat_msg_type FK
  timestamp_with_time_zone send_after
  timestamp_with_time_zone created_at
  timestamp_with_time_zone updated_at
  jsonb format_arguments
}
"public.bank" {
  uuid *pk
  varchar_64_ bank_short_name
  varchar_64_ bank_full_name
  text logo
  boolean is_securities
}
"public.device" {
  uuid *pk
  uuid user_fk FK
  text fcm_token
  varchar_4_ os
  varchar_8_ version
  timestamp_with_time_zone created_at
  timestamp_with_time_zone updated_at
  varchar_64_ device_id
  boolean logged_in
}
"public.refresh_token" {
  text opaque_hash
  text refresh_token
  timestamp_with_time_zone created_at
  timestamp_with_time_zone updated_at
  uuid user_pk
  timestamp_with_time_zone expires_at
}
"public.stops" {
  uuid *pk
  varchar_127_ name_kor
  varchar_127_ name_eng
  timestamp_with_time_zone created_at
  timestamp_with_time_zone updated_at
  double_precision lat
  double_precision lng
}
"public.app_version" {
  varchar_32_ ios_min_version
  varchar_32_ ios_latest_version
  varchar_32_ aos_min_version
  varchar_32_ aos_latest_version
}
"public.user_bank" {
  uuid user_fk FK
  uuid bank_fk FK
  varchar_64_ account
}
"public.user_pot_room" {
  uuid pot_room_fk FK
  uuid user_fk FK
  boolean is_host
  boolean is_archived
}
"public.user_consent" {
  uuid user_fk FK
  varchar_255_ term
  timestamp_with_time_zone created_at
  timestamp_with_time_zone updated_at
}
"public.pot_event" {
  uuid pot_fk FK
  timestamp_with_time_zone timestamp
  smallint id
  pot_event_type type
  jsonb data
}
"public.report" {
  uuid *pk
  uuid pot_room_fk FK
  uuid user_fk FK
  uuid target_user_fk FK
  timestamp_with_time_zone created_at
  timestamp_with_time_zone updated_at
  text reason
}
"public.admin_account" {
  uuid *pk
  varchar_64_ email
  admin_account_role role
  timestamp_with_time_zone created_at
  timestamp_with_time_zone updated_at
}
"public.admin_chat_view_log" {
  uuid *pk
  uuid pot_room_fk FK
  varchar_64_ admin_email
  timestamp_with_time_zone created_at
}
"public.fofo_chat_delivery" {
  uuid *pk
  uuid pot_fk FK
  jsonb events
  jsonb user_pks
  text pot_name
  timestamp_with_time_zone next_attempt_at
  timestamp_with_time_zone created_at
  jsonb progress
  timestamp_with_time_zone expires_at
  uuid lease_token
  timestamp_with_time_zone lease_until
}
"public.admin_audit_log" {
  uuid *pk
  varchar_64_ admin_email
  admin_audit_log_action action
  admin_audit_log_target_type target_type
  varchar_64_ target_id
  jsonb before
  jsonb after
  admin_audit_log_result result
  varchar_45_ ip
  timestamp_with_time_zone created_at
}
```

---

> Generated by [tbls](https://github.com/k1LoW/tbls)
