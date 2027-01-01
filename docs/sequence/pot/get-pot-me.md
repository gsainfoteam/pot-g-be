# GET /api/v1/pot/me

PGB-129 · 내가 속한 팟 목록 (진행 중 / 해산됨)

```mermaid
sequenceDiagram
  autonumber
  actor Client
  participant Guard as UserGuard
  participant Controller as PotController
  participant PotService
  participant PotRoomRepository
  participant RouteService
  participant PostgreSQL@{ "type": "database" }

  Client->>Guard: GET /api/v1/pot/me
  Note over Client,Guard: ref: UserGuard — flow/auth-guards.md<br/>401 Token expired / Invalid token / Token not active / Authentication failed
  Guard->>Controller: 요청 전달
  Controller->>PotService: getMyPot(userCtx)
  PotService->>PotRoomRepository: getUserPotRoomList(userId)
  PotRoomRepository->>PostgreSQL: SELECT users ⋈ user_pot_room ⋈ pot_room ⋈ pot_event (삭제·chat_v1 제외)
  Note over PotRoomRepository: 팟별로 이벤트 reduce
  PotService->>RouteService: getRouteById (캐시)
  PotService-->>Client: 200 {pot_list, archived_pot_list}
```
