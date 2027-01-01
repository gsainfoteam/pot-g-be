# GET /api/v1/user/info

PGB-129 · 내 정보, 푸시 설정, 정산 계좌, 약관 동의

```mermaid
sequenceDiagram
  autonumber
  actor Client
  participant Guard as UserGuard
  participant Controller as UserController
  participant UserService
  participant UserRepository
  participant UserConsentRepository
  participant PostgreSQL@{ "type": "database" }

  Client->>Guard: GET /api/v1/user/info
  Note over Client,Guard: ref: UserGuard — flow/auth-guards.md<br/>401 Token expired / Invalid token / Token not active / Authentication failed
  Guard->>Controller: 요청 전달
  Controller->>UserService: getUserInfo(userCtx)
  par
    UserService->>UserRepository: getUserInfoByPk(userId, devicePk)
    UserRepository->>PostgreSQL: SELECT users, user_alarm_setting, user_bank, bank
  and
    UserService->>UserConsentRepository: findByUserFk(userId)
    UserConsentRepository->>PostgreSQL: SELECT user_consent
  end
  alt 사용자 없음
    UserService--xClient: 401 User Not Found
  end
  UserService-->>Client: 200 {id, name, email, push_setting, accounting, terms}
```
