# POST /api/v1/user/refresh

PGB-129 · opaque refresh token 으로 access token 재발급

```mermaid
sequenceDiagram
  autonumber
  actor Client
  participant Controller as UserController
  participant UserService
  participant UserAuthService
  participant RefreshTokenRepository
  participant UserRepository
  participant PostgreSQL@{ "type": "database" }

  Client->>Controller: POST /api/v1/user/refresh
  Controller->>UserService: refresh(refresh_token)
  UserService->>UserAuthService: validateOpaqueHash(refresh_token)
  UserAuthService->>RefreshTokenRepository: findByOpaqueHash
  RefreshTokenRepository->>PostgreSQL: SELECT refresh_token
  alt 없음
    UserAuthService--xClient: 401 Refresh token not found
  else 저장된 refresh JWT 검증 실패 (만료 등)
    UserAuthService--xClient: 401 Invalid refresh token
  end
  UserAuthService-->>UserService: userId, devicePk
  UserService->>UserRepository: findUserByPk(userId)
  alt 없거나 탈퇴한 사용자
    UserService--xClient: 401 User Not Found
  end
  UserService->>UserAuthService: refreshAccessToken(user, devicePk)
  UserService-->>Client: 201 {access_token}
```
