# PATCH /api/manager/v1/route/:pk/delay-check

PGB-129 · 노선의 지연 확인 알림 켜기·끄기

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
  participant PostgreSQL@{ "type": "database" }

  Client->>Guard: PATCH /api/manager/v1/route/:pk/delay-check
  Note over Client,Guard: ref: ManagerGuard — flow/manager-guards.md<br/>401 Token expired / Invalid token / Token not active / Authentication failed
  Guard->>Pipe: 요청 검증
  alt 검증 실패 (pk UUID, delay_check_enabled boolean)
    Pipe--xClient: 400 (pk: Validation failed (uuid is expected), body: class-validator 메시지)
  end
  Pipe->>Controller: 요청 전달
  Controller->>AdminRouteService: updateRouteDelayCheck(pk, req)
  rect rgba(120, 120, 120, 0.12)
    Note over AdminRouteService,PostgreSQL: transaction (DatabaseService.db.transaction)
    AdminRouteService->>RouteRepository: findByPk(tx)
    alt 없음
      AdminRouteService--xClient: 400 Route not found.
    end
    AdminRouteService->>RouteAdminRepository: update
    RouteAdminRepository->>PostgreSQL: UPDATE route
  end
  Note over AdminRouteService: 지연 확인은 DB 를 직접 읽으므로 캐시를 갱신하지 않는다
  AdminRouteService-->>Client: 200 노선
```
