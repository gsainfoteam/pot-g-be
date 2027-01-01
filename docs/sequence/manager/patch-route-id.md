# PATCH /api/manager/v1/route/:pk

PGB-129 · 노선 이름 변경

```mermaid
sequenceDiagram
  autonumber
  actor Client
  participant Guard as ManagerGuard
  participant Pipe as ValidationPipe
  participant Controller as AdminRouteController
  participant AdminRouteService
  participant RouteRepository
  participant RouteAdminRepository
  participant RouteService
  participant PostgreSQL@{ "type": "database" }

  Client->>Guard: PATCH /api/manager/v1/route/:pk
  Note over Client,Guard: ref: ManagerGuard — flow/manager-guards.md<br/>401 Token expired / Invalid token / Token not active / Authentication failed
  Guard->>Pipe: 요청 검증
  alt 검증 실패 (pk UUID, 이름 1~64자)
    Pipe--xClient: 400 (pk: Validation failed (uuid is expected), body: class-validator 메시지)
  end
  Pipe->>Controller: 요청 전달
  Controller->>AdminRouteService: updateRouteName(pk, req)
  rect rgba(120, 120, 120, 0.12)
    Note over AdminRouteService,PostgreSQL: transaction (DatabaseService.db.transaction)
    AdminRouteService->>RouteRepository: findByPk(tx)
    alt 없음
      AdminRouteService--xClient: 400 Route not found.
    end
    AdminRouteService->>RouteAdminRepository: update
    RouteAdminRepository->>PostgreSQL: UPDATE route
  end
  AdminRouteService->>RouteService: cacheData()
  RouteService->>PostgreSQL: SELECT stops, route
  AdminRouteService-->>Client: 200 노선
```
