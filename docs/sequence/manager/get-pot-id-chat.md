# GET /api/manager/v1/pot/:pk/chat

PGB-129 · 신고된 팟의 채팅 열람. 열람 기록을 남긴다

```mermaid
sequenceDiagram
  autonumber
  actor Client
  participant Guard as ManagerGuard
  participant Pipe as ValidationPipe
  participant Controller as AdminPotController
  participant AdminPotService
  participant PotRoomAdminRepository
  participant ReportAdminRepository
  participant AdminChatViewLogRepository
  participant PotEventAdminRepository
  participant UserRepository
  participant PostgreSQL@{ "type": "database" }

  Client->>Guard: GET /api/manager/v1/pot/:pk/chat
  Note over Client,Guard: ref: ManagerGuard — flow/manager-guards.md<br/>401 Token expired / Invalid token / Token not active / Authentication failed
  Guard->>Pipe: 요청 검증
  alt 검증 실패 (pk UUID)
    Pipe--xClient: 400 (Validation failed (uuid is expected))
  end
  Pipe->>Controller: 요청 전달
  Controller->>AdminPotService: getChat(pk, 관리자 email)
  AdminPotService->>PotRoomAdminRepository: findByPk
  PotRoomAdminRepository->>PostgreSQL: SELECT pot_room
  alt 없음
    AdminPotService--xClient: 404 Pot not found.
  end
  AdminPotService->>ReportAdminRepository: existsByPotRoomPk
  ReportAdminRepository->>PostgreSQL: SELECT report
  alt 신고 없음
    AdminPotService--xClient: 403 Chat is only viewable for reported pots.
  end
  AdminPotService->>AdminChatViewLogRepository: insert(potPk, email)
  AdminChatViewLogRepository->>PostgreSQL: INSERT admin_chat_view_log
  Note over AdminPotService: 기록을 먼저 남긴 뒤 조회
  AdminPotService->>PotEventAdminRepository: findChatEvents
  PotEventAdminRepository->>PostgreSQL: SELECT pot_event(chat_v1)
  AdminPotService->>UserRepository: getUserProfileByPks
  AdminPotService-->>Client: 200 {users, messages}
```
