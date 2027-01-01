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
  participant PostgreSQL@{ "type": "database" }

  Client->>Pipe: POST /api/manager/v1/auth/login
  alt 검증 실패 (code, redirect_uri, code_verifier 누락)
    Pipe--xClient: 400 (class-validator 메시지)
  end
  Pipe->>Controller: 요청 전달
  Controller->>ManagerAuthService: login(code, redirect_uri, code_verifier)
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
  alt 등록되지 않은 계정
    ManagerAuthService--xClient: 403 This account is not allowed as a manager.
  else @gm.gist.ac.kr 아님
    ManagerAuthService--xClient: 403 Forbidden
  end
  Note over ManagerAuthService: JWT 1d, issuer PotG-Manager (RS256)
  ManagerAuthService-->>Client: 201 {access_token}
```
