# POST /api/v1/user/push

PGB-129 · 기기의 푸시 알림 설정 변경

```mermaid
sequenceDiagram
  autonumber
  actor Client
  participant Guard as UserGuard
  participant Pipe as ValidationPipe
  participant Controller as UserController
  participant UserService
  participant UserAlarmSettingRepository
  participant PostgreSQL@{ "type": "database" }

  Client->>Guard: POST /api/v1/user/push
  Note over Client,Guard: ref: UserGuard — flow/auth-guards.md<br/>401 Token expired / Invalid token / Token not active / Authentication failed
  Guard->>Pipe: 본문 검증
  alt 푸시 설정 값이 불리언이 아님
    Pipe--xClient: 400 Bad Request Exception
  end
  Pipe->>Controller: 요청 전달
  Controller->>UserService: setPushSettings(chat_push, marketing_push, pot_in_out_push)
  UserService->>UserAlarmSettingRepository: findByDeviceFk(devicePk)
  UserAlarmSettingRepository->>PostgreSQL: SELECT user_alarm_setting
  alt 설정 행 없음
    rect rgba(120, 120, 120, 0.12)
      Note over UserService,PostgreSQL: transaction (DatabaseService.db.transaction)
      UserService->>PostgreSQL: INSERT (보내지 않은 항목은 false)
    end
  else 보낸 값이 기존과 다름
    rect rgba(120, 120, 120, 0.12)
      Note over UserService,PostgreSQL: transaction (DatabaseService.db.transaction)
      UserService->>PostgreSQL: UPDATE user_alarm_setting
    end
  end
  UserService-->>Client: 201 현재 설정
```
