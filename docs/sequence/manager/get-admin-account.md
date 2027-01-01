# GET /api/manager/v1/admin-account

PGB-129 · 관리자 계정 목록

```mermaid
sequenceDiagram
  autonumber
  actor Client
  participant Guard as ManagerGuard
  participant Controller as AdminAccountController
  participant AdminAccountService
  participant AdminAccountRepository
  participant PostgreSQL@{ "type": "database" }

  Client->>Guard: GET /api/manager/v1/admin-account
  Note over Client,Guard: ref: ManagerGuard — flow/manager-guards.md<br/>401 Token expired / Invalid token / Token not active / Authentication failed
  Guard->>Controller: 요청 전달
  Controller->>AdminAccountService: list()
  AdminAccountService->>AdminAccountRepository: findAll
  AdminAccountRepository->>PostgreSQL: SELECT admin_account
  AdminAccountService-->>Client: 200 목록
```
