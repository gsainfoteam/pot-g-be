# PATCH /api/manager/v1/route/stop/:pk

PGB-129 · 정류장 수정

```mermaid
sequenceDiagram
  autonumber
  actor Client
  participant Guard as ManagerGuard
  participant Pipe as ValidationPipe
  participant Controller as AdminRouteController
  participant AdminRouteService
  participant StopsRepository
  participant RouteService
  participant PostgreSQL@{ "type": "database" }

  Client->>Guard: PATCH /api/manager/v1/route/stop/:pk
  Note over Client,Guard: ref: ManagerGuard — flow/manager-guards.md<br/>401 Token expired / Invalid token / Token not active / Authentication failed
  Guard->>Pipe: 요청 검증
  alt 검증 실패 (pk UUID, 이름 1~127자, lat·lng 좌표)
    Pipe--xClient: 400 (pk: Validation failed (uuid is expected), body: class-validator 메시지)
  end
  Pipe->>Controller: 요청 전달
  Controller->>AdminRouteService: updateStop(pk, req)
  AdminRouteService->>StopsRepository: findByPk
  StopsRepository->>PostgreSQL: SELECT stops
  alt 없음
    AdminRouteService--xClient: 400 Stop not found.
  end
  rect rgba(120, 120, 120, 0.12)
    Note over AdminRouteService,PostgreSQL: transaction (DatabaseService.db.transaction)
    AdminRouteService->>PostgreSQL: UPDATE stops (lat·lng 없으면 유지)
  end
  AdminRouteService->>RouteService: cacheData()
  RouteService->>PostgreSQL: SELECT stops, route
  AdminRouteService-->>Client: 200 정류장
```
