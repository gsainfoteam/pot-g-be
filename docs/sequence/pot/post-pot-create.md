# POST /api/v1/pot/create

PGB-129 · 팟 생성. 생성자가 방장이 되고 포포 메시지를 예약한다

```mermaid
sequenceDiagram
  autonumber
  actor Client
  participant Guard as UserGuard
  participant Pipe as ValidationPipe
  participant Controller as PotController
  participant PotService
  participant RouteService
  participant FofoService
  participant PostgreSQL@{ "type": "database" }

  Client->>Guard: POST /api/v1/pot/create
  Note over Client,Guard: ref: UserGuard — flow/auth-guards.md<br/>401 Token expired / Invalid token / Token not active / Authentication failed
  Guard->>Pipe: 본문 검증
  alt 필수 입력 누락 또는 노선 UUID, 날짜, 인원 정수 형식 오류
    Pipe--xClient: 400 Bad Request Exception
  end
  Pipe->>Controller: 요청 전달
  Controller->>PotService: createPot(route_id, starts_at, ends_at, max_count)
  PotService->>RouteService: getRoutesWithStops() (메모리 캐시, 삭제 노선 제외)
  alt 노선 없음
    PotService--xClient: 400 Route not found
  end
  Note over PotService: create_v1 을 reduce (검증 포함)
  alt 검증 실패
    PotService--xClient: 201 {result: DepartureAvailableBeforeNow / InvalidDepartureAvailableTime / TooFarDepartureAvailableTime / InvalidCapacity}
  end
  Note over PotService: 시작·종료는 현재 이후, 시작 ≤ 종료, 간격 ≤ 24h, 종료 ≤ 2주 뒤, 인원 2~4
  rect rgba(120, 120, 120, 0.12)
    Note over PotService,PostgreSQL: transaction (DatabaseService.db.transaction)
    PotService->>PostgreSQL: INSERT pot_room
    PotService->>PostgreSQL: INSERT pot_event(create_v1)
    PotService->>PostgreSQL: INSERT user_pot_room(is_host=true)
  end
  Note over Controller,FofoService: ── 커밋 뒤 ── flow/fofo-send-and-reserve.md
  alt 출발 확정 요청 발송 시각(starts_at + offset)이 미래
    PotService-)FofoService: asyncReserveFofoChatMsg(popo-departure-confirm-request-v1)
  else 이미 지남
    PotService-)FofoService: asyncSendFofoChatMsgToPotRoom(popo-departure-confirm-request-v1)
  end
  PotService-)FofoService: asyncReserveFofoChatMsgFromAnchor(popo-auto-archive-no-departure-confirm-v1, ends_at)
  PotService-->>Client: 201 {id, result: OK}
```
