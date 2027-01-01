# GET /api/v1/pot/:potPk/overview

PGB-129 · 참여 전에도 볼 수 있는 팟 요약

```mermaid
sequenceDiagram
  autonumber
  actor Client
  participant Guard as UserGuard
  participant Pipe as ParseUUIDPipe
  participant Controller as PotController
  participant PotService
  participant PotRoomRepository
  participant UserRepository
  participant RouteService
  participant PostgreSQL@{ "type": "database" }

  Client->>Guard: GET /api/v1/pot/:potPk/overview
  Note over Client,Guard: ref: UserGuard — flow/auth-guards.md<br/>401 Token expired / Invalid token / Token not active / Authentication failed
  Guard->>Pipe: potPk 검증
  alt potPk 가 UUID 아님
    Pipe--xClient: 400 Validation failed (uuid is expected)
  end
  Pipe->>Controller: 요청 전달
  Controller->>PotService: getPotOverview(potPk)
  PotService->>PotRoomRepository: getPotRoomInfoByPk(potPk)
  PotRoomRepository->>PostgreSQL: SELECT pot_room ⋈ pot_event (삭제·chat_v1 제외)
  alt 결과 없음
    PotService--xClient: 400 Pot not found
  end
  PotService->>UserRepository: getUserProfileByPks(참여한 적 있는 사용자)
  UserRepository->>PostgreSQL: SELECT users
  PotService->>RouteService: getRouteById (캐시)
  PotService-->>Client: 200 {route, users_info(현재 참여 중이고 탈퇴하지 않은 사용자만)}
```
