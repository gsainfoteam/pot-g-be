# PATCH /api/manager/v1/admin-account/:pk

PGB-129 · 관리자 role 변경 (superadmin)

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

  Client->>Guard: PATCH /api/manager/v1/admin-account/:pk
  Note over Client,Guard: ref: ManagerGuard + SuperAdminGuard — flow/manager-guards.md<br/>401 (토큰 오류) / 403 Superadmin privilege is required.
  Guard->>Audit: 가드 통과
  Audit->>PostgreSQL: 변경 전 대상 조회
  Audit->>Pipe: 요청 검증
  alt 검증 실패 (pk UUID, role enum)
    Pipe--xAudit: 400 (pk: Validation failed (uuid is expected), body: class-validator 메시지)
    Audit--xClient: failure 기록 후 그대로 전달
  end
  Pipe->>Controller: 요청 전달
  Controller->>AdminAccountService: updateRole(pk, role)
  AdminAccountService->>AdminAccountRepository: findByPk
  AdminAccountRepository->>PostgreSQL: SELECT admin_account
  alt 없음
    AdminAccountService--xAudit: 404 Admin account not found.
    Audit--xClient: failure 기록 후 그대로 전달
  else 본인 계정
    AdminAccountService--xAudit: 403 You cannot change your own role.
    Audit--xClient: failure 기록 후 그대로 전달
  end
  rect rgba(120, 120, 120, 0.12)
    Note over AdminAccountService,PostgreSQL: transaction (DatabaseService.db.transaction)
    AdminAccountService->>PostgreSQL: UPDATE admin_account.role
  end
  AdminAccountService-->>Audit: 변경된 계정
  Audit->>PostgreSQL: 변경 후 대상 조회
  Audit->>PostgreSQL: INSERT admin_audit_log (admin_role_update, success, 역할의 변경 전후 값)
  Audit-->>Client: 200 변경된 계정
  Note over Audit,PostgreSQL: 검증·처리 예외는 failure로 기록한 뒤 원래 오류를 전달. 기록 실패 시 요청 결과는 그대로 전달
```
