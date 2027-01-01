# POST /api/v1/user/device

PGB-129 · FCM 토큰 등 기기 정보를 갱신하고 로그인 상태로 표시

```mermaid
sequenceDiagram
  autonumber
  actor Client
  participant Guard as UserGuard
  participant Pipe as ValidationPipe
  participant Controller as UserController
  participant UserService
  participant DeviceRepository
  participant PostgreSQL@{ "type": "database" }

  Client->>Guard: POST /api/v1/user/device
  Note over Client,Guard: ref: UserGuard — flow/auth-guards.md<br/>401 Token expired / Invalid token / Token not active / Authentication failed
  Guard->>Pipe: 본문 검증
  alt fcm_token, os 또는 version 타입 오류
    Pipe--xClient: 400 Bad Request Exception
  end
  Pipe->>Controller: 요청 전달
  Controller->>UserService: setDeviceInfo(fcm_token, os, version)
  UserService->>DeviceRepository: findByPkAndUserFk(devicePk, userId)
  DeviceRepository->>PostgreSQL: SELECT device
  alt 기기 없음
    UserService--xClient: 403 Device not found
  end
  Note over UserService: 값이 있는 항목만 덮어쓰고 loggedIn = true
  rect rgba(120, 120, 120, 0.12)
    Note over UserService,PostgreSQL: transaction (DatabaseService.db.transaction)
    UserService->>PostgreSQL: UPDATE device
  end
  Note over UserService: 갱신 실패 / fcm_token 누락은 로그만 남긴다
  UserService-->>Client: 201 {result: OK}
```
