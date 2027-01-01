# GET /api/manager/v1/pot

PGB-129 · 전체 팟 목록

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

  Client->>Guard: GET /api/manager/v1/pot
  Note over Client,Guard: ref: ManagerGuard — flow/manager-guards.md<br/>401 Token expired / Invalid token / Token not active / Authentication failed
  Guard->>Pipe: 요청 검증
  alt 검증 실패 (page ≥ 0, size 1~100, search ≤ 64자)
    Pipe--xClient: 400 (class-validator 메시지)
  end
  Pipe->>Controller: 요청 전달
  Controller->>AdminPotService: listAll(search, page, size)
  par
    AdminPotService->>PotRoomAdminRepository: findAllWithDeparture
    PotRoomAdminRepository->>PostgreSQL: SELECT pot_room (검색어만) 이름·pk 검색, startsAt DESC
  and
    AdminPotService->>PotRoomAdminRepository: countForAdmin
    PotRoomAdminRepository->>PostgreSQL: COUNT pot_room
  end
  AdminPotService->>RouteRepository: findAllWithStops
  RouteRepository->>PostgreSQL: SELECT route, stops
  Note over AdminPotService: status 는 pot_room 컬럼만으로 판단
  AdminPotService-->>Client: 200 {items, total, page, size}
```
