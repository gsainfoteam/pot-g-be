# POST /api/v1/pot/:potPk/out

PGB-129 · 팟 퇴장. 방장이면 다음 사람에게 넘기고, 마지막이면 해산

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

  Client->>Guard: POST /api/v1/pot/:potPk/out
  Note over Client,Guard: ref: UserGuard — flow/auth-guards.md<br/>401 Token expired / Invalid token / Token not active / Authentication failed
  Guard->>Pipe: potPk 검증
  alt potPk 가 UUID 아님
    Pipe--xClient: 400 Validation failed (uuid is expected)
  end
  Pipe->>Controller: 요청 전달
  Controller->>PotService: leavePot(potPk)
  rect rgba(120, 120, 120, 0.12)
    Note over PotService,PostgreSQL: transaction (DatabaseService.db.transaction)
    PotService->>PostgreSQL: SELECT pot_room FOR UPDATE (lockPot)
    PotService->>PotEventRepository: findByIdWithoutChat(potPk, tx)
    PotEventRepository->>PostgreSQL: SELECT pot_event (chat_v1 제외)
    Note over PotService: 잠금 뒤 이벤트를 재생해 최신 상태를 복원하고 새 이벤트 생성
    alt 팟 없음
      PotService--xClient: 201 {result: PotNotExist}
    end
    Note over PotService: PotEventReducer.reduce(user_leave_v1, 검증 포함)
    alt 검증 실패
      PotService--xClient: 201 {result: PotAlreadyClosed / UserNotInPot / NotYetPaymentConfirmed / NotYetPaymentCompleted / AfterDepartureConfirmed}
    end
    Note over PotService: 정산 대상인데 미확인이면 NotYetPaymentConfirmed<br/>정산 요청자인데 미확인 대상이 남으면 NotYetPaymentCompleted<br/>출발 확정 후 정산 요청 전이면 AfterDepartureConfirmed
    PotService->>PostgreSQL: INSERT pot_event(user_leave_v1, host_changed_to)
    PotService->>PostgreSQL: DELETE user_pot_room
    opt 남은 사람이 있고 방장이 바뀜
      PotService->>PostgreSQL: UPDATE user_pot_room.is_host
    end
    opt 남은 참여자 0명
      PotService->>PotService: archivePotInTransaction(pot, tx) — flow/pot-archive.md
    end
  end
  Note over Controller,BroadcastingService: ── 커밋 뒤 ──
  PotService-)BroadcastingService: asyncBroadcastPotEvent(user_leave_v1, 남은 참여자)
  Note over BroadcastingService: flow/pot-event-broadcast.md
  opt 남은 참여자 0명
    PotService-)BroadcastingService: asyncBroadcastPotEvent(archive_v1)
  end
  PotService-->>Client: 201 {result: OK}
```
