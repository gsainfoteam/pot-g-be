# POST /api/v1/user/consent

PGB-129 · 약관 동의 추가 (이미 동의한 항목은 건너뜀)

```mermaid
sequenceDiagram
  autonumber
  actor Client
  participant Guard as UserGuard
  participant Pipe as ValidationPipe
  participant Controller as UserController
  participant UserService
  participant UserConsentRepository
  participant PostgreSQL@{ "type": "database" }

  Client->>Guard: POST /api/v1/user/consent
  Note over Client,Guard: ref: UserGuard — flow/auth-guards.md<br/>401 Token expired / Invalid token / Token not active / Authentication failed
  Guard->>Pipe: 본문 검증
  alt 약관 필드가 문자열 배열이 아님
    Pipe--xClient: 400 Bad Request Exception
  end
  Pipe->>Controller: 요청 전달
  Controller->>UserService: consent(required_terms, optional_terms)
  UserService->>UserConsentRepository: findByUserFk
  UserConsentRepository->>PostgreSQL: SELECT user_consent
  Note over UserService: 기존·중복 항목 제거
  opt 추가할 항목 있음
    rect rgba(120, 120, 120, 0.12)
      Note over UserService,PostgreSQL: transaction (DatabaseService.db.transaction)
      UserService->>PostgreSQL: INSERT user_consent (bulk)
    end
  end
  UserService-->>Client: 201 {result: OK}
```
