# PATCH /api/manager/v1/route/:pk

PGB-129 · 노선 이름 변경

```mermaid
sequenceDiagram
  autonumber
  actor Client
  participant Guard as ManagerGuard
  participant Audit as AuditInterceptor
  participant Pipe as ValidationPipe
  participant Controller as AdminRouteController
  participant AdminRouteService
  participant RouteRepository
  participant RouteAdminRepository
  participant RouteService
  participant PostgreSQL@{ "type": "database" }

  Client->>Guard: PATCH /api/manager/v1/route/:pk
  Note over Client,Guard: ref: ManagerGuard — flow/manager-guards.md<br/>401 Token expired / Invalid token / Token not active / Authentication failed
  Guard->>Audit: 가드 통과
  Audit->>PostgreSQL: 변경 전 대상 조회
  Audit->>Pipe: 요청 검증
  alt 검증 실패 (pk UUID, 이름 1~64자)
    Pipe--xAudit: 400 (pk: Validation failed (uuid is expected), body: class-validator 메시지)
    Audit--xClient: failure 기록 후 그대로 전달
  end
  Pipe->>Controller: 요청 전달
  Controller->>AdminRouteService: updateRouteName(pk, req)
  rect rgba(120, 120, 120, 0.12)
    Note over AdminRouteService,PostgreSQL: transaction (DatabaseService.db.transaction)
    AdminRouteService->>RouteRepository: findByPk(tx)
    alt 없음
      AdminRouteService--xAudit: 400 Route not found.
      Audit--xClient: failure 기록 후 그대로 전달
    end
    AdminRouteService->>RouteAdminRepository: update
    RouteAdminRepository->>PostgreSQL: UPDATE route
  end
  AdminRouteService->>RouteService: cacheData()
  RouteService->>PostgreSQL: SELECT stops, route
  AdminRouteService-->>Audit: 노선
  Audit->>PostgreSQL: 변경 후 대상 조회
  Audit->>PostgreSQL: INSERT admin_audit_log (route_update, success, 노선의 변경 필드)
  Audit-->>Client: 200 노선
  Note over Audit,PostgreSQL: 검증·처리 예외는 failure로 기록한 뒤 원래 오류를 전달. 기록 실패 시 요청 결과는 그대로 전달
```
