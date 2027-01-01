# PATCH /api/manager/v1/fofo-messages/:type

PGB-129 · 포포 문구·발송 여부·발송 시점 변경 후 캐시 갱신

```mermaid
sequenceDiagram
  autonumber
  actor Client
  participant Guard as ManagerGuard
  participant Pipe as ValidationPipe
  participant Controller as AdminFofoMessageController
  participant AdminFofoMessageService
  participant FofoChatMsgAdminRepository
  participant FofoService
  participant PostgreSQL@{ "type": "database" }

  Client->>Guard: PATCH /api/manager/v1/fofo-messages/:type
  Note over Client,Guard: ref: ManagerGuard — flow/manager-guards.md<br/>401 Token expired / Invalid token / Token not active / Authentication failed
  Guard->>Pipe: 요청 검증
  alt 검증 실패 (message 필수, enabled boolean, offset_minutes -43200~43200)
    Pipe--xClient: 400 (class-validator 메시지)
  end
  Pipe->>Controller: 요청 전달
  Controller->>AdminFofoMessageService: update(type, message, enabled, offset_minutes)
  AdminFofoMessageService->>FofoChatMsgAdminRepository: findByType
  FofoChatMsgAdminRepository->>PostgreSQL: SELECT fofo_chat_msg
  alt 알 수 없는 type 또는 행 없음
    AdminFofoMessageService--xClient: 404 Fofo message not found
  else 잘못된 placeholder
    AdminFofoMessageService--xClient: 400 message has an invalid placeholder
  else 예약형인데 offset_minutes 없음
    AdminFofoMessageService--xClient: 400 offset_minutes is required for scheduled messages
  else 지연 확인인데 offset_minutes ≥ 0
    AdminFofoMessageService--xClient: 400 offset_minutes must be negative for delay check messages
  end
  rect rgba(120, 120, 120, 0.12)
    Note over AdminFofoMessageService,PostgreSQL: transaction (DatabaseService.db.transaction)
    AdminFofoMessageService->>PostgreSQL: UPDATE fofo_chat_msg
  end
  AdminFofoMessageService->>FofoService: reloadFofoChatMsgs() (최대 3회)
  alt 3회 모두 실패
    FofoService--xClient: 500 An unexpected error occurred. (DB 는 이미 변경됨)
  end
  Note over AdminFofoMessageService: 이미 만들어진 예약의 send_after 는 바뀌지 않는다
  AdminFofoMessageService-->>Client: 200 변경된 설정
```
