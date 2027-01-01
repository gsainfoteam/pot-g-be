# POST /api/v1/pot/:potPk/report

PGB-129 · 팟 참여자 신고. DB 저장 후 Slack report 채널 알림

```mermaid
sequenceDiagram
  autonumber
  actor Client
  participant Guard as UserGuard
  participant UUIDPipe as ParseUUIDPipe
  participant Pipe as ValidationPipe
  participant Controller as PotController
  participant PotService
  participant PotEventRepository
  participant ReportRepository
  participant PostgreSQL@{ "type": "database" }
  participant Slack

  Client->>Guard: POST /api/v1/pot/:potPk/report
  Note over Client,Guard: ref: UserGuard — flow/auth-guards.md<br/>401 Token expired / Invalid token / Token not active / Authentication failed
  Guard->>UUIDPipe: potPk 검증
  alt potPk 가 UUID 아님
    UUIDPipe--xClient: 400 Validation failed (uuid is expected)
  end
  UUIDPipe->>Pipe: 본문 검증
  alt report_target_id UUID 또는 reason 1~500자 검증 실패
    Pipe--xClient: 400 Bad Request Exception
  end
  Pipe->>Controller: 요청 전달
  Controller->>PotService: reportUser(potPk, report_target_id, reason)
  PotService->>PotEventRepository: findByIdWithoutChat(potPk)
  PotEventRepository->>PostgreSQL: SELECT pot_event (chat_v1 제외)
  Note over PotService: 이벤트를 reduce 해 Pot 상태 복원
  alt 팟 없음
    PotService--xClient: 400 Pot not found
  else 요청자가 참여 중이 아님
    PotService--xClient: 403 User not in pot
  else 대상이 참여한 적 없음
    PotService--xClient: 400 Report target user not in pot
  end
  rect rgba(120, 120, 120, 0.12)
    Note over PotService,PostgreSQL: transaction (DatabaseService.db.transaction)
    PotService->>PostgreSQL: INSERT report
  end
  PotService->>Slack: sendText (report 채널)
  Note over PotService,Slack: 전송 실패는 로그만 남긴다
  PotService-->>Client: 201 {result: OK}
```
