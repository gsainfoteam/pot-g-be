# POST /api/v1/pot/:potPk/kick

PGB-129 · 방장의 강퇴 (body user_id 필수, UUID)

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
  participant BroadcastingService
  participant PostgreSQL@{ "type": "database" }

  Client->>Guard: POST /api/v1/pot/:potPk/kick
  Note over Client,Guard: ref: UserGuard — flow/auth-guards.md<br/>401 Token expired / Invalid token / Token not active / Authentication failed
  Guard->>UUIDPipe: potPk 검증
  alt potPk 가 UUID 아님
    UUIDPipe--xClient: 400 Validation failed (uuid is expected)
  end
  UUIDPipe->>Pipe: 본문 검증
  alt user_id 누락 또는 UUID 아님
    Pipe--xClient: 400 Bad Request Exception
  end
  Pipe->>Controller: 요청 전달
  Controller->>PotService: kickUserFromPot(potPk, user_id)
  rect rgba(120, 120, 120, 0.12)
    Note over PotService,PostgreSQL: transaction (DatabaseService.db.transaction)
    PotService->>PostgreSQL: SELECT pot_room FOR UPDATE (lockPot)
    PotService->>PotEventRepository: findByIdWithoutChat(potPk, tx)
    PotEventRepository->>PostgreSQL: SELECT pot_event (chat_v1 제외)
    Note over PotService: 잠금 뒤 이벤트를 재생해 최신 상태를 복원하고 새 이벤트 생성
    alt 팟 없음
      PotService--xClient: 201 {result: PotNotExist}
    end
    Note over PotService: PotEventReducer.reduce(user_kick_v1, 검증 포함)
    alt 검증 실패
      PotService--xClient: 201 {result: PotAlreadyClosed / AfterDepartureConfirmed / NotAHost / CannotKickSelf / UserNotInPot / NotYetPaymentConfirmed}
    end
    PotService->>PostgreSQL: INSERT pot_event(user_kick_v1)
    PotService->>PostgreSQL: DELETE user_pot_room (대상)
  end
  Note over Controller,BroadcastingService: ── 커밋 뒤 ──
  PotService-)BroadcastingService: asyncBroadcastPotEvent(user_kick_v1, 남은 참여자 + 강퇴 대상)
  Note over BroadcastingService: flow/pot-event-broadcast.md
  PotService-->>Client: 201 {result: OK}
```
