# GET /api/v1/discovery/list

PGB-129 · 참여 가능한 팟 검색 (인증 없음)

```mermaid
sequenceDiagram
  autonumber
  actor Client
  participant Pipe as ValidationPipe
  participant Controller as DiscoveryController
  participant PotGDiscoveryService
  participant PotRoomRepository
  participant RouteService
  participant PostgreSQL@{ "type": "database" }

  Client->>Pipe: GET /api/v1/discovery/list
  alt 검증 실패 (route_id UUID, 날짜, offset ≥ 0, limit 1~100)
    Pipe--xClient: 400 (class-validator 메시지)
  end
  Pipe->>Controller: 요청 전달
  Controller->>PotGDiscoveryService: searchPotList(route_id, starts_at, ends_at, offset, limit)
  PotGDiscoveryService->>PotRoomRepository: searchPotList
  PotRoomRepository->>PostgreSQL: SELECT pot_room (미해산·미삭제·미확정, 기간 겹침) OFFSET offset × limit
  PotGDiscoveryService->>PotRoomRepository: countPotList
  PotRoomRepository->>PostgreSQL: COUNT pot_room
  PotGDiscoveryService->>RouteService: getRouteById (캐시)
  PotGDiscoveryService-->>Client: 200 {total, offset, limit, list}
```
