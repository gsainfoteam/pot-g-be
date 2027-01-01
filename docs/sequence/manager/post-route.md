# POST /api/manager/v1/route

PGB-129 · 왕복 노선 2개 생성

```mermaid
sequenceDiagram
  autonumber
  actor Client
  participant Guard as ManagerGuard
  participant Pipe as ValidationPipe
  participant Controller as AdminRouteController
  participant AdminRouteService
  participant StopsRepository
  participant RouteAdminRepository
  participant RouteService
  participant PostgreSQL@{ "type": "database" }

  Client->>Guard: POST /api/manager/v1/route
  Note over Client,Guard: ref: ManagerGuard — flow/manager-guards.md<br/>401 Token expired / Invalid token / Token not active / Authentication failed
  Guard->>Pipe: 요청 검증
  alt 검증 실패 (정류장 pk UUID, 이름 4개 1~64자)
    Pipe--xClient: 400 (class-validator 메시지)
  end
  Pipe->>Controller: 요청 전달
  Controller->>AdminRouteService: createRoute(req)
  alt 출발 = 도착
    AdminRouteService--xClient: 400 Departure and arrival stops must be different.
  end
  AdminRouteService->>StopsRepository: findByPk × 2
  StopsRepository->>PostgreSQL: SELECT stops
  alt 출발 / 도착 정류장 없음
    AdminRouteService--xClient: 400 Departure stop not found. / Arrival stop not found.
  end
  rect rgba(120, 120, 120, 0.12)
    Note over AdminRouteService,PostgreSQL: transaction (DatabaseService.db.transaction)
    AdminRouteService->>RouteAdminRepository: insert(정방향), insert(역방향)
    RouteAdminRepository->>PostgreSQL: INSERT route × 2
  end
  AdminRouteService->>RouteService: cacheData()
  RouteService->>PostgreSQL: SELECT stops, route
  AdminRouteService-->>Client: 201 [정방향, 역방향]
```
