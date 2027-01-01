# GET /api/manager/v1/fofo-message-status/sent

PGB-129 · 발송된 포포 메시지 이력

```mermaid
sequenceDiagram
  autonumber
  actor Client
  participant Guard as ManagerGuard
  participant Pipe as ValidationPipe
  participant Controller as AdminFofoMessageStatusController
  participant AdminFofoMessageStatusService
  participant FofoChatStatusAdminRepository
  participant PostgreSQL@{ "type": "database" }

  Client->>Guard: GET /api/manager/v1/fofo-message-status/sent
  Note over Client,Guard: ref: ManagerGuard — flow/manager-guards.md<br/>401 Token expired / Invalid token / Token not active / Authentication failed
  Guard->>Pipe: 요청 검증
  alt 검증 실패 (page ≥ 0, size 1~100)
    Pipe--xClient: 400 (class-validator 메시지)
  end
  Pipe->>Controller: 요청 전달
  Controller->>AdminFofoMessageStatusService: listSent(page, size)
  par
    AdminFofoMessageStatusService->>FofoChatStatusAdminRepository: 목록
    FofoChatStatusAdminRepository->>PostgreSQL: SELECT pot_event(popo_chat_v1) ⋈ pot_room
  and
    AdminFofoMessageStatusService->>FofoChatStatusAdminRepository: 전체 건수
    FofoChatStatusAdminRepository->>PostgreSQL: COUNT
  end
  AdminFofoMessageStatusService-->>Client: 200 {items, total, page, size}
```
