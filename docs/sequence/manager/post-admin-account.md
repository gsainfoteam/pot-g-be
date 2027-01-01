# POST /api/manager/v1/admin-account

PGB-129 · 관리자 계정 등록 (superadmin)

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

  Client->>Guard: POST /api/manager/v1/admin-account
  Note over Client,Guard: ref: ManagerGuard + SuperAdminGuard — flow/manager-guards.md<br/>401 (토큰 오류) / 403 Superadmin privilege is required.
  Guard->>Audit: 가드 통과
  Audit->>Pipe: 요청 검증
  alt 검증 실패 (email 형식, role enum)
    Pipe--xAudit: 400 (class-validator 메시지)
    Audit--xClient: failure 기록 후 그대로 전달
  end
  Pipe->>Controller: 요청 전달
  Controller->>AdminAccountService: create(email, role)
  alt @gm.gist.ac.kr 아님
    AdminAccountService--xAudit: 400 Only gm.gist.ac.kr emails can be registered.
    Audit--xClient: failure 기록 후 그대로 전달
  end
  AdminAccountService->>AdminAccountRepository: findByEmail
  AdminAccountRepository->>PostgreSQL: SELECT admin_account
  alt 이미 등록됨
    AdminAccountService--xAudit: 409 This admin email is already registered.
    Audit--xClient: failure 기록 후 그대로 전달
  end
  rect rgba(120, 120, 120, 0.12)
    Note over AdminAccountService,PostgreSQL: transaction (DatabaseService.db.transaction)
    AdminAccountService->>PostgreSQL: INSERT admin_account (role 기본 admin)
  end
  AdminAccountService-->>Audit: 등록된 계정
  Audit->>PostgreSQL: INSERT admin_audit_log (admin_create, success, 응답과 생성된 계정 pk)
  Audit-->>Client: 201 등록된 계정
  Note over Audit,PostgreSQL: 검증·처리 예외는 failure로 기록한 뒤 원래 오류를 전달. 기록 실패 시 요청 결과는 그대로 전달
```
