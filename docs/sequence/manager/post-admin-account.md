# POST /api/manager/v1/admin-account

PGB-129 · 관리자 계정 등록 (superadmin)

```mermaid
sequenceDiagram
  autonumber
  actor Client
  participant Guard as ManagerGuard
  participant +
  participant SuperAdminGuard
  participant Pipe as ValidationPipe
  participant Controller as AdminAccountController
  participant AdminAccountService
  participant AdminAccountRepository
  participant PostgreSQL@{ "type": "database" }

  Client->>Guard: POST /api/manager/v1/admin-account
  Note over Client,Guard: ref: ManagerGuard + SuperAdminGuard — flow/manager-guards.md<br/>401 (토큰 오류) / 403 Superadmin privilege is required.
  Guard->>Pipe: 요청 검증
  alt 검증 실패 (email 형식, role enum)
    Pipe--xClient: 400 (class-validator 메시지)
  end
  Pipe->>Controller: 요청 전달
  Controller->>AdminAccountService: create(email, role)
  alt @gm.gist.ac.kr 아님
    AdminAccountService--xClient: 400 Only gm.gist.ac.kr emails can be registered.
  end
  AdminAccountService->>AdminAccountRepository: findByEmail
  AdminAccountRepository->>PostgreSQL: SELECT admin_account
  alt 이미 등록됨
    AdminAccountService--xClient: 409 This admin email is already registered.
  end
  rect rgba(120, 120, 120, 0.12)
    Note over AdminAccountService,PostgreSQL: transaction (DatabaseService.db.transaction)
    AdminAccountService->>PostgreSQL: INSERT admin_account (role 기본 admin)
  end
  AdminAccountService-->>Client: 201 등록된 계정
```
