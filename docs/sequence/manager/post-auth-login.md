# POST /api/manager/v1/auth/login

PGB-129 · IdP authorization code(PKCE)로 매니저 로그인

```mermaid
sequenceDiagram
  autonumber
  actor Client
  participant Pipe as ValidationPipe
  participant Controller as ManagerAuthController
  participant ManagerAuthService
  participant InfoteamIdpService
  participant IdP as Infoteam IdP
  participant AdminAccountRepository
  participant Audit as AdminAuditLogService
  participant PostgreSQL@{ "type": "database" }

  Client->>Pipe: POST /api/manager/v1/auth/login
  alt 검증 실패 (code, redirect_uri, code_verifier 누락)
    Pipe--xClient: 400 (class-validator 메시지)
  end
  Pipe->>Controller: 요청 전달
  Controller->>ManagerAuthService: login(code, redirect_uri, code_verifier, ip)
  ManagerAuthService->>InfoteamIdpService: exchangeAuthorizationCode
  InfoteamIdpService->>IdP: POST /oauth/token (authorization_code)
  alt 교환 실패
    InfoteamIdpService--xClient: 401 Failed to exchange authorization code
  end
  ManagerAuthService->>InfoteamIdpService: validateAccessToken
  InfoteamIdpService->>IdP: GET /oauth/userinfo
  alt IdP 401 / 그 밖의 오류
    InfoteamIdpService--xClient: 401 Unauthorized / 500 Internal Server Error
  end
  ManagerAuthService->>AdminAccountRepository: findByEmail(소문자 email)
  AdminAccountRepository->>PostgreSQL: SELECT admin_account
  alt 등록되지 않은 계정 또는 JWT 발급 실패
    ManagerAuthService->>Audit: record(login, failure, email, ip)
    Audit->>PostgreSQL: INSERT admin_audit_log
    ManagerAuthService--xClient: 원래 오류 (미등록 403, 발급 오류 등)
  else JWT 발급 성공
    Note over ManagerAuthService: JWT 1d, issuer PotG-Manager (RS256)
    ManagerAuthService->>Audit: record(login, success, email, ip)
    Audit->>PostgreSQL: INSERT admin_audit_log
    ManagerAuthService-->>Client: 201 {access_token}
  end
  Note over Audit,PostgreSQL: 기록 실패 시 요청 결과는 그대로 전달. 로그에 인증 코드, PKCE 검증값, 토큰은 저장하지 않음
```
