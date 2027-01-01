# 팟 해산

PGB-129 · 마지막 퇴장, 탈퇴, 예약 자동 해산, 관리자 일괄 해산이 공유한다

```mermaid
sequenceDiagram
  autonumber
  participant Caller
  participant PotService
  participant PostgreSQL@{ "type": "database" }
  participant BroadcastingService

  Caller->>PotService: archivePot(pot, tx?) / archivePotInTransaction
  rect rgba(120, 120, 120, 0.12)
    Note over PotService,PostgreSQL: transaction (DatabaseService.db.transaction)
    Note over PotService: archive_v1 reduce (이미 해산이면 PotAlreadyClosed)
    PotService->>PostgreSQL: UPDATE pot_room.is_archived
    PotService->>PostgreSQL: UPDATE user_pot_room.is_archived
    PotService->>PostgreSQL: INSERT pot_event(archive_v1)
    PotService->>PostgreSQL: DELETE fofo_chat_reservation (팟 전체)
  end
  alt archivePot
    PotService-)BroadcastingService: asyncBroadcastPotEvent(archive_v1)
    Note over Caller,PotService: tx 를 넘겨받으면 커밋 전에 예약된다
  else 예약 자동 해산
    Note over Caller,PotService: delivery 로 전달 — flow/fofo-reserved-delivery.md
  end
```
