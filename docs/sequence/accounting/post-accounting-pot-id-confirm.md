# POST /api/v1/accounting/pot/:potPk/confirm

PGB-129 · 결제자가 송금 여부를 표시. 전원 완료면 자동 해산 예약

```mermaid
sequenceDiagram
  autonumber
  actor Client
  participant Guard as UserGuard
  participant UUIDPipe as ParseUUIDPipe
  participant Pipe as ValidationPipe
  participant Controller as AccountingController
  participant AccountingService
  participant PotService
  participant BroadcastingService
  participant FofoService
  participant PostgreSQL@{ "type": "database" }

  Client->>Guard: POST /api/v1/accounting/pot/:potPk/confirm
  Note over Client,Guard: ref: UserGuard — flow/auth-guards.md<br/>401 Token expired / Invalid token / Token not active / Authentication failed
  Guard->>UUIDPipe: potPk 검증
  alt potPk 가 UUID 아님
    UUIDPipe--xClient: 400 Validation failed (uuid is expected)
  end
  UUIDPipe->>Pipe: 본문 검증
  alt accounting_results 누락 또는 결과 배열 형식 오류
    Pipe--xClient: 400 Bad Request Exception
  end
  Pipe->>Controller: 요청 전달
  Controller->>AccountingService: confirmAccounting(potPk, accounting_results)
  rect rgba(120, 120, 120, 0.12)
    Note over AccountingService,PostgreSQL: transaction (DatabaseService.db.transaction)
    AccountingService->>PotService: lockPot(potPk, tx)
    PotService->>PostgreSQL: SELECT pot_room FOR UPDATE
    PotService->>PostgreSQL: SELECT pot_event (잠금 뒤 최신 상태 재생)
    alt 팟 없음
      AccountingService--xClient: 201 {result: PotNotExist}
    else 정산 요청 전
      AccountingService--xClient: 201 {result: NotYetRequested}
    else 요청자가 아님
      AccountingService--xClient: 201 {result: NotAccountingRequester}
    end
    Note over AccountingService: accounting_confirm_v1 reduce (검증 포함)
    alt 검증 실패
      AccountingService--xClient: 201 {result: PotAlreadyClosed / NotYetRequested / BeforeDeparture}
    end
    AccountingService->>PostgreSQL: INSERT pot_event(accounting_confirm_v1)
  end
  Note over Controller,FofoService: ── 커밋 뒤 ──
  AccountingService-)BroadcastingService: asyncBroadcastPotEvent(accounting_confirm_v1)
  opt 잠금 중 확인 이벤트를 반영한 결과 남은 송금 대상 0명
    AccountingService-)FofoService: send popo-auto-archive-accounting-fin-v1
    AccountingService-)FofoService: reserve popo-auto-archive-v1 (확인 이벤트 시각 + offset)
  end
  AccountingService-->>Client: 201 {result: OK}
```
