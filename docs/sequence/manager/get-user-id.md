# GET /api/manager/v1/user/:pk

PGB-129 · 사용자 상세와 기기 목록

```mermaid
sequenceDiagram
  autonumber
  actor Client
  participant Guard as ManagerGuard
  participant Pipe as ValidationPipe
  participant Controller as AdminUserController
  participant AdminUserService
  participant AdminUserRepository
  participant PostgreSQL@{ "type": "database" }

  Client->>Guard: GET /api/manager/v1/user/:pk
  Note over Client,Guard: ref: ManagerGuard — flow/manager-guards.md<br/>401 Token expired / Invalid token / Token not active / Authentication failed
  Guard->>Pipe: 요청 검증
  alt 검증 실패 (pk UUID)
    Pipe--xClient: 400 (Validation failed (uuid is expected))
  end
  Pipe->>Controller: 요청 전달
  Controller->>AdminUserService: getDetail(pk)
  AdminUserService->>AdminUserRepository: findByPk
  AdminUserRepository->>PostgreSQL: SELECT users
  alt 없음
    AdminUserService--xClient: 404 User not found.
  end
  AdminUserService->>AdminUserRepository: findDevices
  AdminUserRepository->>PostgreSQL: SELECT device, user_alarm_setting
  AdminUserService-->>Client: 200 {..., devices} (FCM 토큰은 보유 여부만)
```
