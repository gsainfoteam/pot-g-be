# DELETE /api/manager/v1/admin-account/:pk

PGB-129 · 관리자 계정 삭제 (superadmin)

```mermaid
sequenceDiagram
  autonumber
  actor Client
  participant Guard as ManagerGuard
  participant +
  participant SuperAdminGuard
  participant Audit as AuditInterceptor
  participant Pipe as ValidationPipe
  participant Controller as AdminAccountController
  participant AdminAccountService
  participant AdminAccountRepository
  participant PostgreSQL@{ "type": "database" }

  Client->>Guard: DELETE /api/manager/v1/admin-account/:pk
  Note over Client,Guard: ref: ManagerGuard + SuperAdminGuard — flow/manager-guards.md<br/>401 (토큰 오류) / 403 Superadmin privilege is required.
  Guard->>Audit: 가드 통과
  Audit->>PostgreSQL: 변경 전 대상 조회
  Audit->>Pipe: 요청 검증
  alt 검증 실패 (pk UUID)
    Pipe--xAudit: 400 (Validation failed (uuid is expected))
    Audit--xClient: failure 기록 후 그대로 전달
  end
  Pipe->>Controller: 요청 전달
  Controller->>AdminAccountService: remove(pk)
  AdminAccountService->>AdminAccountRepository: findByPk
  AdminAccountRepository->>PostgreSQL: SELECT admin_account
  alt 없음
    AdminAccountService--xAudit: 404 Admin account not found.
    Audit--xClient: failure 기록 후 그대로 전달
  else 본인 계정
    AdminAccountService--xAudit: 403 You cannot remove yourself.
    Audit--xClient: failure 기록 후 그대로 전달
  else 대상이 superadmin
    AdminAccountService--xAudit: 403 Superadmin accounts cannot be removed. Demote to admin first.
    Audit--xClient: failure 기록 후 그대로 전달
  end
  rect rgba(120, 120, 120, 0.12)
    Note over AdminAccountService,PostgreSQL: transaction (DatabaseService.db.transaction)
    AdminAccountService->>PostgreSQL: DELETE admin_account WHERE role='admin'
    alt 삭제된 행 없음 (그 사이 superadmin 이 됨)
      AdminAccountService--xAudit: 403 Superadmin accounts cannot be removed. Demote to admin first.
      Audit--xClient: failure 기록 후 그대로 전달
    end
  end
  AdminAccountService-->>Audit: {result: OK}
  Audit->>PostgreSQL: INSERT admin_audit_log (admin_delete, success, 삭제 전 계정 스냅샷)
  Audit-->>Client: 200 {result: OK}
  Note over Audit,PostgreSQL: 검증·처리 예외는 failure로 기록한 뒤 원래 오류를 전달. 기록 실패 시 요청 결과는 그대로 전달
```
