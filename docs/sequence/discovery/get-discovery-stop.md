# GET /api/v1/discovery/stop

PGB-129 · 정류장 목록 (인증 없음, 캐시)

```mermaid
sequenceDiagram
  autonumber
  actor Client
  participant Controller as DiscoveryController
  participant PotGDiscoveryService
  participant RouteService

  Client->>Controller: GET /api/v1/discovery/stop
  Controller->>PotGDiscoveryService: getStops()
  PotGDiscoveryService->>RouteService: getStops()
  Note over RouteService: 메모리 캐시, DB 조회 없음
  PotGDiscoveryService-->>Client: 200 목록
```
