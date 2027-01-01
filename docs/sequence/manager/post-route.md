# POST /api/manager/v1/route

PGB-129 · 왕복 노선 2개 생성

```mermaid
sequenceDiagram
  autonumber
  actor Client
  participant Guard as ManagerGuard
  participant Audit as AuditInterceptor
  participant Pipe as ValidationPipe
  participant Controller as AdminRouteController
  participant AdminRouteService
  participant StopsRepository
  participant RouteAdminRepository
  participant RouteService
  participant PostgreSQL@{ "type": "database" }

  Client->>Guard: POST /api/manager/v1/route
  Note over Client,Guard: ref: ManagerGuard — flow/manager-guards.md<br/>401 Token expired / Invalid token / Token not active / Authentication failed
  Guard->>Audit: 가드 통과
  Audit->>Pipe: 요청 검증
  alt 검증 실패 (정류장 pk UUID, 이름 4개 1~64자)
    Pipe--xAudit: 400 (class-validator 메시지)
    Audit--xClient: failure 기록 후 그대로 전달
  end
  Pipe->>Controller: 요청 전달
  Controller->>AdminRouteService: createRoute(req)
  alt 출발 = 도착
    AdminRouteService--xAudit: 400 Departure and arrival stops must be different.
    Audit--xClient: failure 기록 후 그대로 전달
  end
  AdminRouteService->>StopsRepository: findByPk × 2
  StopsRepository->>PostgreSQL: SELECT stops
  alt 출발 / 도착 정류장 없음
    AdminRouteService--xAudit: 400 Departure stop not found. / Arrival stop not found.
    Audit--xClient: failure 기록 후 그대로 전달
  end
  rect rgba(120, 120, 120, 0.12)
    Note over AdminRouteService,PostgreSQL: transaction (DatabaseService.db.transaction)
    AdminRouteService->>RouteAdminRepository: insert(정방향), insert(역방향)
    RouteAdminRepository->>PostgreSQL: INSERT route × 2
  end
  AdminRouteService->>RouteService: cacheData()
  RouteService->>PostgreSQL: SELECT stops, route
  AdminRouteService-->>Audit: [정방향, 역방향]
  Audit->>PostgreSQL: INSERT admin_audit_log (route_create, success, 생성한 두 노선의 응답과 첫 노선 pk)
  Audit-->>Client: 201 [정방향, 역방향]
  Note over Audit,PostgreSQL: 검증·처리 예외는 failure로 기록한 뒤 원래 오류를 전달. 기록 실패 시 요청 결과는 그대로 전달
```
