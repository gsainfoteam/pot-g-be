# 관리자 인증·권한 (ManagerGuard, SuperAdminGuard)

PGB-129 · role 은 토큰이 아니라 DB 의 현재 값을 쓴다

```mermaid
sequenceDiagram
  autonumber
  actor Client
  participant Guard as ManagerGuard
  participant Strategy as ManagerJwtStrategy
  participant AdminAccountRepository
  participant PostgreSQL@{ "type": "database" }
  participant Super as SuperAdminGuard
  participant Controller

  Client->>Guard: Authorization: Bearer manager token
  Guard->>Strategy: RS256, issuer PotG-Manager 검증
  alt 토큰 오류
    Guard--xClient: 401 Token expired / Invalid token / Token not active / Authentication failed
  end
  Strategy->>AdminAccountRepository: findByEmail
  AdminAccountRepository->>PostgreSQL: SELECT admin_account
  alt 삭제된 계정
    Guard--xClient: 401 Authentication failed
  end
  Guard->>Super: ManagerContext(email, role)
  opt superadmin 전용 API
    alt role 이 superadmin 아님
      Super--xClient: 403 Superadmin privilege is required.
    end
  end
  Super->>Controller: 요청 전달
```
