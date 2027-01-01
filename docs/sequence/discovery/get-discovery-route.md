# GET /api/v1/discovery/route

PGB-129 · 삭제되지 않은 노선 목록 (인증 없음, 캐시)

```mermaid
sequenceDiagram
  autonumber
  actor Client
  participant Controller as DiscoveryController
  participant PotGDiscoveryService
  participant RouteService

  Client->>Controller: GET /api/v1/discovery/route
  Controller->>PotGDiscoveryService: getRoutes()
  PotGDiscoveryService->>RouteService: getRoutesWithStops()
  Note over RouteService: 메모리 캐시, DB 조회 없음
  PotGDiscoveryService-->>Client: 200 목록
```
