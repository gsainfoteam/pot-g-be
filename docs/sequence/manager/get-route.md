# GET /api/manager/v1/route

PGB-129 · 노선 목록 (삭제 포함, DB 직접 조회)

```mermaid
sequenceDiagram
  autonumber
  actor Client
  participant Guard as ManagerGuard
  participant Controller as AdminRouteController
  participant AdminRouteService
  participant RouteRepository
  participant PostgreSQL@{ "type": "database" }

  Client->>Guard: GET /api/manager/v1/route
  Note over Client,Guard: ref: ManagerGuard — flow/manager-guards.md<br/>401 Token expired / Invalid token / Token not active / Authentication failed
  Guard->>Controller: 요청 전달
  Controller->>AdminRouteService: listRoutes()
  AdminRouteService->>RouteRepository: findAllWithStops
  RouteRepository->>PostgreSQL: SELECT route, stops
  AdminRouteService-->>Client: 200 목록
```
