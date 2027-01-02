# POST /api/manager/v1/route/stop

PGB-129 · 정류장 생성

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
  participant RouteService
  participant PostgreSQL@{ "type": "database" }

  Client->>Guard: POST /api/manager/v1/route/stop
  Note over Client,Guard: ref: ManagerGuard — flow/manager-guards.md<br/>401 Token expired / Invalid token / Token not active / Authentication failed
  Guard->>Audit: 가드 통과
  Audit->>Pipe: 요청 검증
  alt 검증 실패 (이름 1~127자, lat·lng 좌표)
    Pipe--xAudit: 400 (class-validator 메시지)
    Audit--xClient: failure 기록 후 그대로 전달
  end
  Pipe->>Controller: 요청 전달
  Controller->>AdminRouteService: createStop(req)
  rect rgba(120, 120, 120, 0.12)
    Note over AdminRouteService,PostgreSQL: transaction (DatabaseService.db.transaction)
    AdminRouteService->>StopsRepository: insert
    StopsRepository->>PostgreSQL: INSERT stops
  end
  AdminRouteService->>RouteService: cacheData()
  RouteService->>PostgreSQL: SELECT stops, route
  AdminRouteService-->>Audit: 정류장
  Audit->>PostgreSQL: INSERT admin_audit_log (stop_create, success, 응답과 생성된 정류장 pk)
  Audit-->>Client: 201 정류장
  Note over Audit,PostgreSQL: 검증·처리 예외는 failure로 기록한 뒤 원래 오류를 전달. 기록 실패 시 요청 결과는 그대로 전달
```
