# GET /api/manager/v1/user/:pk/pots

PGB-129 · 사용자가 참여했던 팟 (퇴장·강퇴 포함)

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

  Client->>Guard: GET /api/manager/v1/user/:pk/pots
  Note over Client,Guard: ref: ManagerGuard — flow/manager-guards.md<br/>401 Token expired / Invalid token / Token not active / Authentication failed
  Guard->>Pipe: 요청 검증
  alt 검증 실패 (pk UUID, page ≥ 0, size 1~100)
    Pipe--xClient: 400 (pk: Validation failed (uuid is expected), query: class-validator 메시지)
  end
  Pipe->>Controller: 요청 전달
  Controller->>AdminUserService: listPots(pk, page, size)
  AdminUserService->>AdminUserRepository: findByPk
  AdminUserRepository->>PostgreSQL: SELECT users
  alt 없음
    AdminUserService--xClient: 404 User not found.
  end
  par
    AdminUserService->>AdminUserRepository: findPots
  and
    AdminUserService->>AdminUserRepository: countPots
  end
  AdminUserRepository->>PostgreSQL: SELECT pot_room (create_v1·user_in_v1 이력 기준)
  AdminUserService-->>Client: 200 {items, total, page, size}
```
