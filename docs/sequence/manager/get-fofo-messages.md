# GET /api/manager/v1/fofo-messages

PGB-129 · 포포 메시지 설정 목록

```mermaid
sequenceDiagram
  autonumber
  actor Client
  participant Guard as ManagerGuard
  participant Controller as AdminFofoMessageController
  participant AdminFofoMessageService
  participant FofoChatMsgAdminRepository
  participant PostgreSQL@{ "type": "database" }

  Client->>Guard: GET /api/manager/v1/fofo-messages
  Note over Client,Guard: ref: ManagerGuard — flow/manager-guards.md<br/>401 Token expired / Invalid token / Token not active / Authentication failed
  Guard->>Controller: 요청 전달
  Controller->>AdminFofoMessageService: list()
  AdminFofoMessageService->>FofoChatMsgAdminRepository: findAll
  FofoChatMsgAdminRepository->>PostgreSQL: SELECT fofo_chat_msg
  Note over AdminFofoMessageService: 코드 메타데이터가 있는 type 만, type 순
  AdminFofoMessageService-->>Client: 200 목록
```
