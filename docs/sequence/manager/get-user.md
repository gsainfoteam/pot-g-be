# GET /api/manager/v1/user

PGB-129 · 사용자 검색 목록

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

  Client->>Guard: GET /api/manager/v1/user
  Note over Client,Guard: ref: ManagerGuard — flow/manager-guards.md<br/>401 Token expired / Invalid token / Token not active / Authentication failed
  Guard->>Pipe: 요청 검증
  alt 검증 실패 (검색어 길이, status, page ≥ 0, size 1~100)
    Pipe--xClient: 400 (class-validator 메시지)
  end
  Pipe->>Controller: 요청 전달
  Controller->>AdminUserService: list(name, pk, idp_sub, email, status, page, size)
  par
    AdminUserService->>AdminUserRepository: findAll
  and
    AdminUserService->>AdminUserRepository: count
  end
  AdminUserRepository->>PostgreSQL: SELECT / COUNT users (부분 일치)
  AdminUserService-->>Client: 200 {items, total, page, size}
```
