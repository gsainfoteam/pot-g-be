# DELETE /api/manager/v1/admin-account/:pk

PGB-129 · 관리자 계정 삭제 (superadmin)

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

  Client->>Guard: DELETE /api/manager/v1/admin-account/:pk
  Note over Client,Guard: ref: ManagerGuard + SuperAdminGuard — flow/manager-guards.md<br/>401 (토큰 오류) / 403 Superadmin privilege is required.
  Guard->>Pipe: 요청 검증
  alt 검증 실패 (pk UUID)
    Pipe--xClient: 400 (Validation failed (uuid is expected))
  end
  Pipe->>Controller: 요청 전달
  Controller->>AdminAccountService: remove(pk)
  AdminAccountService->>AdminAccountRepository: findByPk
  AdminAccountRepository->>PostgreSQL: SELECT admin_account
  alt 없음
    AdminAccountService--xClient: 404 Admin account not found.
  else 본인 계정
    AdminAccountService--xClient: 403 You cannot remove yourself.
  else 대상이 superadmin
    AdminAccountService--xClient: 403 Superadmin accounts cannot be removed. Demote to admin first.
  end
  rect rgba(120, 120, 120, 0.12)
    Note over AdminAccountService,PostgreSQL: transaction (DatabaseService.db.transaction)
    AdminAccountService->>PostgreSQL: DELETE admin_account WHERE role='admin'
    alt 삭제된 행 없음 (그 사이 superadmin 이 됨)
      AdminAccountService--xClient: 403 Superadmin accounts cannot be removed. Demote to admin first.
    end
  end
  AdminAccountService-->>Client: 200 {result: OK}
```
