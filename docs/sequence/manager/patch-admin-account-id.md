# PATCH /api/manager/v1/admin-account/:pk

PGB-129 · 관리자 role 변경 (superadmin)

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

  Client->>Guard: PATCH /api/manager/v1/admin-account/:pk
  Note over Client,Guard: ref: ManagerGuard + SuperAdminGuard — flow/manager-guards.md<br/>401 (토큰 오류) / 403 Superadmin privilege is required.
  Guard->>Pipe: 요청 검증
  alt 검증 실패 (pk UUID, role enum)
    Pipe--xClient: 400 (pk: Validation failed (uuid is expected), body: class-validator 메시지)
  end
  Pipe->>Controller: 요청 전달
  Controller->>AdminAccountService: updateRole(pk, role)
  AdminAccountService->>AdminAccountRepository: findByPk
  AdminAccountRepository->>PostgreSQL: SELECT admin_account
  alt 없음
    AdminAccountService--xClient: 404 Admin account not found.
  else 본인 계정
    AdminAccountService--xClient: 403 You cannot change your own role.
  end
  rect rgba(120, 120, 120, 0.12)
    Note over AdminAccountService,PostgreSQL: transaction (DatabaseService.db.transaction)
    AdminAccountService->>PostgreSQL: UPDATE admin_account.role
  end
  AdminAccountService-->>Client: 200 변경된 계정
```
