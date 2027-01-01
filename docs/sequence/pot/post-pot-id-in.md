# POST /api/v1/pot/:potPk/in

PGB-129 · 팟 참여

```mermaid
sequenceDiagram
  autonumber
  actor Client
  participant Guard as UserGuard
  participant Pipe as ParseUUIDPipe
  participant Controller as PotController
  participant PotService
  participant PotEventRepository
  participant BroadcastingService
  participant PostgreSQL@{ "type": "database" }

  Client->>Guard: POST /api/v1/pot/:potPk/in
  Note over Client,Guard: ref: UserGuard — flow/auth-guards.md<br/>401 Token expired / Invalid token / Token not active / Authentication failed
  Guard->>Pipe: potPk 검증
  alt potPk 가 UUID 아님
    Pipe--xClient: 400 Validation failed (uuid is expected)
  end
  Pipe->>Controller: 요청 전달
  Controller->>PotService: enterPot(potPk)
  PotService->>PotEventRepository: findByIdWithoutChat(potPk)
  PotEventRepository->>PostgreSQL: SELECT pot_event (chat_v1 제외)
  Note over PotService: 이벤트를 reduce 해 Pot 상태 복원
  alt 팟 없음
    PotService--xClient: 201 {result: PotNotExist}
  end
  alt 이미 참여 중
    PotService-->>Client: 201 {result: OK}
  end
  Note over PotService: PotEventReducer.reduce(user_in_v1, 검증 포함)
  alt 검증 실패
    PotService--xClient: 201 {result: PotAlreadyClosed / PotFull / AfterDepartureConfirmed}
  end
  rect rgba(120, 120, 120, 0.12)
    Note over PotService,PostgreSQL: transaction (DatabaseService.db.transaction)
    PotService->>PostgreSQL: INSERT pot_event(user_in_v1)
    PotService->>PostgreSQL: INSERT user_pot_room
  end
  Note over Controller,BroadcastingService: ── 커밋 뒤 ──
  PotService-)BroadcastingService: asyncBroadcastPotEvent(user_in_v1, 본인을 뺀 참여자)
  Note over BroadcastingService: flow/pot-event-broadcast.md
  PotService-->>Client: 201 {result: OK}
```
