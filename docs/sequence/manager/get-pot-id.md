# GET /api/manager/v1/pot/:pk

PGB-129 · 팟 상세 (채팅 제외 이벤트 이력 포함)

```mermaid
sequenceDiagram
  autonumber
  actor Client
  participant Guard as ManagerGuard
  participant Pipe as ValidationPipe
  participant Controller as AdminPotController
  participant AdminPotService
  participant PotRoomAdminRepository
  participant PotEventAdminRepository
  participant RouteRepository
  participant UserRepository
  participant ReportAdminRepository
  participant PostgreSQL@{ "type": "database" }

  Client->>Guard: GET /api/manager/v1/pot/:pk
  Note over Client,Guard: ref: ManagerGuard — flow/manager-guards.md<br/>401 Token expired / Invalid token / Token not active / Authentication failed
  Guard->>Pipe: 요청 검증
  alt 검증 실패 (pk UUID)
    Pipe--xClient: 400 (Validation failed (uuid is expected))
  end
  Pipe->>Controller: 요청 전달
  Controller->>AdminPotService: getDetail(pk)
  AdminPotService->>PotRoomAdminRepository: findByPk
  PotRoomAdminRepository->>PostgreSQL: SELECT pot_room
  alt 없음
    AdminPotService--xClient: 404 Pot not found.
  end
  AdminPotService->>PotEventAdminRepository: findEventsWithoutChat
  PotEventAdminRepository->>PostgreSQL: SELECT pot_event
  Note over AdminPotService: reduce 로 현재 상태 계산
  AdminPotService->>RouteRepository: findAllWithStops
  AdminPotService->>UserRepository: getUserProfileByPks (이벤트에 등장한 UUID)
  AdminPotService->>ReportAdminRepository: existsByPotRoomPk
  AdminPotService-->>Client: 200 상세
```
