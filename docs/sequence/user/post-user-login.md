# POST /api/v1/user/login

PGB-129 · IdP 토큰 로그인. 처음이면 사용자/기기를 만들고 토큰을 발급한다

```mermaid
sequenceDiagram
  autonumber
  actor Client
  participant Pipe as ValidationPipe
  participant Controller as UserController
  participant UserService
  participant InfoteamIdpService as InfoteamIdpService
  participant IdP as Infoteam IdP
  participant UserRepository
  participant DeviceRepository
  participant UserAuthService
  participant PostgreSQL@{ "type": "database" }

  Client->>Pipe: POST /api/v1/user/login
  alt token 또는 device_id 누락, 빈 문자열 또는 타입 오류
    Pipe--xClient: 400 Bad Request Exception
  end
  Pipe->>Controller: 요청 전달
  Controller->>UserService: login(token, device_id)
  UserService->>InfoteamIdpService: validateAccessToken(token)
  InfoteamIdpService->>IdP: GET /oauth/userinfo
  alt IdP 401
    InfoteamIdpService--xClient: 401 Unauthorized
  else 그 밖의 IdP 오류
    InfoteamIdpService--xClient: 500 Internal Server Error
  end
  IdP-->>UserService: sub, name, email
  UserService->>UserRepository: findUserByIdpSub(sub)
  UserRepository->>PostgreSQL: SELECT users (is_deleted = false)
  rect rgba(120, 120, 120, 0.12)
    Note over UserService,PostgreSQL: transaction (DatabaseService.db.transaction)
    alt 신규 사용자
      UserService->>PostgreSQL: INSERT users
      UserService->>PostgreSQL: INSERT device(loggedIn=false), user_alarm_setting(모두 true)
    else 기존 사용자
      UserService->>DeviceRepository: findByDeviceIdAndUserFk
      opt 처음 보는 기기
        UserService->>PostgreSQL: INSERT device, user_alarm_setting
      end
    end
    UserService->>UserAuthService: createNewJwtToken(user, device)
    Note over UserAuthService: access JWT 6h + refresh JWT 30d (RS256)<br/>키는 KeyPairService — flow/jwt-key-pair.md
    UserAuthService->>PostgreSQL: INSERT refresh_token(랜덤 opaque hash, refresh JWT)
  end
  UserService-->>Client: 201 {access_token, refresh_token: opaque hash}
```
