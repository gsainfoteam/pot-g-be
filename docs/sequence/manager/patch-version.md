# PATCH /api/manager/v1/version

PGB-129 · 앱 버전 변경

```mermaid
sequenceDiagram
  autonumber
  actor Client
  participant Guard as ManagerGuard
  participant Pipe as ValidationPipe
  participant Controller as AppVersionManagerController
  participant AppVersionService
  participant AppVersionRepository
  participant PostgreSQL@{ "type": "database" }

  Client->>Guard: PATCH /api/manager/v1/version
  Note over Client,Guard: ref: ManagerGuard — flow/manager-guards.md<br/>401 Token expired / Invalid token / Token not active / Authentication failed
  Guard->>Pipe: 요청 검증
  alt 검증 실패 (x.y.z 형식)
    Pipe--xClient: 400 (class-validator 메시지)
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
  AppVersionService-->>Client: 200 변경된 버전
```
