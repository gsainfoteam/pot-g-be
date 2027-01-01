# PATCH /api/manager/v1/version

PGB-129 · 앱 버전 변경

```mermaid
sequenceDiagram
  autonumber
  actor Client
  participant Guard as ManagerGuard
  participant Audit as AuditInterceptor
  participant Pipe as ValidationPipe
  participant Controller as AppVersionManagerController
  participant AppVersionService
  participant AppVersionRepository
  participant PostgreSQL@{ "type": "database" }

  Client->>Guard: PATCH /api/manager/v1/version
  Note over Client,Guard: ref: ManagerGuard — flow/manager-guards.md<br/>401 Token expired / Invalid token / Token not active / Authentication failed
  Guard->>Audit: 가드 통과
  Audit->>PostgreSQL: 변경 전 대상 조회
  Audit->>Pipe: 요청 검증
  alt 검증 실패 (x.y.z 형식)
    Pipe--xAudit: 400 (class-validator 메시지)
    Audit--xClient: failure 기록 후 그대로 전달
  end
  Pipe->>Controller: 요청 전달
  Controller->>AppVersionService: updateVersion(req)
  Note over AppVersionService: 보낸 항목만 캐시 값에 덮어쓴다
  rect rgba(120, 120, 120, 0.12)
    Note over AppVersionService,PostgreSQL: transaction (DatabaseService.db.transaction)
    AppVersionService->>AppVersionRepository: save
    AppVersionRepository->>PostgreSQL: UPDATE app_version
  end
  Note over AppVersionService: 캐시 교체
  AppVersionService-->>Audit: 변경된 버전
  Audit->>PostgreSQL: 변경 후 대상 조회
  Audit->>PostgreSQL: INSERT admin_audit_log (app_version_update, success, 버전의 변경 필드)
  Audit-->>Client: 200 변경된 버전
  Note over Audit,PostgreSQL: 검증·처리 예외는 failure로 기록한 뒤 원래 오류를 전달. 기록 실패 시 요청 결과는 그대로 전달
```
