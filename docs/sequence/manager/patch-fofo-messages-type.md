# PATCH /api/manager/v1/fofo-messages/:type

PGB-129 · 포포 문구·발송 여부·발송 시점 변경 후 캐시 갱신

```mermaid
sequenceDiagram
  autonumber
  actor Client
  participant Guard as ManagerGuard
  participant Audit as AuditInterceptor
  participant Pipe as ValidationPipe
  participant Controller as AdminFofoMessageController
  participant AdminFofoMessageService
  participant FofoChatMsgAdminRepository
  participant FofoService
  participant PostgreSQL@{ "type": "database" }

  Client->>Guard: PATCH /api/manager/v1/fofo-messages/:type
  Note over Client,Guard: ref: ManagerGuard — flow/manager-guards.md<br/>401 Token expired / Invalid token / Token not active / Authentication failed
  Guard->>Audit: 가드 통과
  Audit->>PostgreSQL: 변경 전 대상 조회
  Audit->>Pipe: 요청 검증
  alt 검증 실패 (message 필수, enabled boolean, offset_minutes -43200~43200)
    Pipe--xAudit: 400 (class-validator 메시지)
    Audit--xClient: failure 기록 후 그대로 전달
  end
  Pipe->>Controller: 요청 전달
  Controller->>AdminFofoMessageService: update(type, message, enabled, offset_minutes)
  AdminFofoMessageService->>FofoChatMsgAdminRepository: findByType
  FofoChatMsgAdminRepository->>PostgreSQL: SELECT fofo_chat_msg
  alt 알 수 없는 type 또는 행 없음
    AdminFofoMessageService--xAudit: 404 Fofo message not found
    Audit--xClient: failure 기록 후 그대로 전달
  else 잘못된 placeholder
    AdminFofoMessageService--xAudit: 400 message has an invalid placeholder
    Audit--xClient: failure 기록 후 그대로 전달
  else 예약형인데 offset_minutes 없음
    AdminFofoMessageService--xAudit: 400 offset_minutes is required for scheduled messages
    Audit--xClient: failure 기록 후 그대로 전달
  else 지연 확인인데 offset_minutes ≥ 0
    AdminFofoMessageService--xAudit: 400 offset_minutes must be negative for delay check messages
    Audit--xClient: failure 기록 후 그대로 전달
  end
  rect rgba(120, 120, 120, 0.12)
    Note over AdminFofoMessageService,PostgreSQL: transaction (DatabaseService.db.transaction)
    AdminFofoMessageService->>PostgreSQL: UPDATE fofo_chat_msg
  end
  AdminFofoMessageService->>FofoService: reloadFofoChatMsgs() (최대 3회)
  alt 3회 모두 실패
    FofoService--xAudit: 500 An unexpected error occurred. (DB 는 이미 변경됨)
    Audit--xClient: failure 기록 후 그대로 전달
  end
  Note over AdminFofoMessageService: 이미 만들어진 예약의 send_after 는 바뀌지 않는다
  AdminFofoMessageService-->>Audit: 변경된 설정
  Audit->>PostgreSQL: 변경 후 대상 조회
  Audit->>PostgreSQL: INSERT admin_audit_log (fofo_message_update, success, 포포 메시지 설정의 변경 필드)
  Audit-->>Client: 200 변경된 설정
  Note over Audit,PostgreSQL: 검증·처리 예외는 failure로 기록한 뒤 원래 오류를 전달. 기록 실패 시 요청 결과는 그대로 전달
```
