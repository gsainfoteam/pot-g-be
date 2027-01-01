# POST /api/v1/user/logout

PGB-129 · refresh token 삭제, 기기 로그아웃

```mermaid
sequenceDiagram
  autonumber
  actor Client
  participant Guard as UserGuard
  participant Pipe as ValidationPipe
  participant Controller as UserController
  participant UserService
  participant DeviceRepository
  participant PostgreSQL@{ "type": "database" }

  Client->>Guard: POST /api/v1/user/logout
  Note over Client,Guard: ref: UserGuard — flow/auth-guards.md<br/>401 Token expired / Invalid token / Token not active / Authentication failed
  Guard->>Pipe: 요청 검증
  alt 검증 실패 (refresh_token 이 비어 있거나 문자열 아님)
    Pipe--xClient: 400 (class-validator 메시지)
  end
  Pipe->>Controller: 요청 전달
  Controller->>UserService: logout(refresh_token)
  UserService->>DeviceRepository: findByPkAndUserFk
  DeviceRepository->>PostgreSQL: SELECT device
  alt 기기 없음
    UserService-->>Client: 201 {result: OK}
  end
  rect rgba(120, 120, 120, 0.12)
    Note over UserService,PostgreSQL: transaction (DatabaseService.db.transaction)
    UserService->>PostgreSQL: DELETE refresh_token (opaque_hash)
    UserService->>PostgreSQL: UPDATE device loggedIn=false
  end
  UserService-->>Client: 201 {result: OK}
```
