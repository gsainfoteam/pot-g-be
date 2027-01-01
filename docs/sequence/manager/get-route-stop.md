# GET /api/manager/v1/route/stop

PGB-129 · 정류장 목록

```mermaid
sequenceDiagram
  autonumber
  actor Client
  participant Guard as ManagerGuard
  participant Controller as AdminRouteController
  participant AdminRouteService
  participant StopsRepository
  participant PostgreSQL@{ "type": "database" }

  Client->>Guard: GET /api/manager/v1/route/stop
  Note over Client,Guard: ref: ManagerGuard — flow/manager-guards.md<br/>401 Token expired / Invalid token / Token not active / Authentication failed
  Guard->>Controller: 요청 전달
  Controller->>AdminRouteService: listStops()
  AdminRouteService->>StopsRepository: findAll
  StopsRepository->>PostgreSQL: SELECT stops
  AdminRouteService-->>Client: 200 목록
```
