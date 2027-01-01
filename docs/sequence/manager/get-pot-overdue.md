# GET /api/manager/v1/pot/overdue

PGB-129 · 출발 예정 시각이 하루 넘게 지난 미해산 팟

```mermaid
sequenceDiagram
  autonumber
  actor Client
  participant Guard as ManagerGuard
  participant Pipe as ValidationPipe
  participant Controller as AdminPotController
  participant AdminPotService
  participant PotRoomAdminRepository
  participant RouteRepository
  participant PostgreSQL@{ "type": "database" }

  Client->>Guard: GET /api/manager/v1/pot/overdue
  Note over Client,Guard: ref: ManagerGuard — flow/manager-guards.md<br/>401 Token expired / Invalid token / Token not active / Authentication failed
  Guard->>Pipe: 요청 검증
  alt 검증 실패 (search ≤ 64자)
    Pipe--xClient: 400 (class-validator 메시지)
  end
  Pipe->>Controller: 요청 전달
  Controller->>AdminPotService: listOverdue(search)
  AdminPotService->>PotRoomAdminRepository: findAllWithDeparture(overdueBefore = 지금 - 1일)
  PotRoomAdminRepository->>PostgreSQL: SELECT pot_room (COALESCE(출발 시각, ends_at) 기준)
  AdminPotService->>RouteRepository: findAllWithStops
  AdminPotService-->>Client: 200 목록
```
