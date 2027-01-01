# 팟 해산

PGB-129 · 마지막 퇴장, 탈퇴, 예약 자동 해산, 관리자 일괄 해산이 공유한다

```mermaid
sequenceDiagram
  autonumber
  participant Caller
  participant PotService
  participant PostgreSQL@{ "type": "database" }
  participant BroadcastingService

  Caller->>PotService: archivePot(pot) / archivePotInTransaction(pot, tx)
  rect rgba(120, 120, 120, 0.12)
    Note over PotService,PostgreSQL: transaction (DatabaseService.db.transaction)
    alt 자체 트랜잭션 (관리자 일괄 해산)
      PotService->>PostgreSQL: SELECT pot_room FOR UPDATE
      PotService->>PostgreSQL: SELECT pot_event (잠금 뒤 최신 상태 재생)
    else 호출자의 트랜잭션 (마지막 퇴장, 탈퇴, 예약 자동 해산)
      Note over Caller,PotService: 호출자가 잠근 팟의 현재 상태를 전달
    end
    Note over PotService: archive_v1 reduce (이미 해산이면 PotAlreadyClosed)
    PotService->>PostgreSQL: UPDATE pot_room.is_archived
    PotService->>PostgreSQL: UPDATE user_pot_room.is_archived
    PotService->>PostgreSQL: INSERT pot_event(archive_v1)
    PotService->>PostgreSQL: DELETE fofo_chat_reservation (팟 전체)
  end
  Note over Caller,BroadcastingService: ── 커밋 뒤 ──
  alt 퇴장·탈퇴·관리자 일괄 해산
    PotService-)BroadcastingService: asyncBroadcastPotEvent(archive_v1)
    Note over Caller,PotService: 퇴장 이벤트가 있으면 먼저 전송
  else 예약 자동 해산
    Note over Caller,PotService: delivery 로 전달 — flow/fofo-reserved-delivery.md
  end
```
