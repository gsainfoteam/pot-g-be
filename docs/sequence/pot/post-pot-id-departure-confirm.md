# POST /api/v1/pot/:potPk/departure/confirm

PGB-129 · 방장의 출발 시간 확정. 행 잠금으로 중복 확정을 막고 포포 예약을 갱신한다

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
  participant PotRoomRepository
  participant DelayCheckService
  participant FofoService
  participant BroadcastingService
  participant PostgreSQL@{ "type": "database" }

  Client->>Guard: POST /api/v1/pot/:potPk/departure/confirm
  Note over Client,Guard: ref: UserGuard — flow/auth-guards.md<br/>401 Token expired / Invalid token / Token not active / Authentication failed
  Guard->>UUIDPipe: potPk 검증
  alt potPk 가 UUID 아님
    UUIDPipe--xClient: 400 Validation failed (uuid is expected)
  end
  UUIDPipe->>Pipe: 본문 검증
  alt departure_time 누락 또는 날짜 형식 오류
    Pipe--xClient: 400 Bad Request Exception
  end
  Pipe->>Controller: 요청 전달
  Controller->>PotService: confirmDepartureTime(potPk, departure_time)
  rect rgba(120, 120, 120, 0.12)
    Note over PotService,PostgreSQL: transaction (DatabaseService.db.transaction)
    PotService->>PotRoomRepository: lockByPk (SELECT pot_room FOR UPDATE)
    PotService->>PotEventRepository: findByIdWithoutChat(potPk, tx)
    PotEventRepository->>PostgreSQL: SELECT pot_event (chat_v1 제외)
    Note over PotService: 잠금 뒤 이벤트를 재생해 최신 상태를 복원하고 새 이벤트 생성
    alt 팟 없음
      PotService--xClient: 201 {result: PotNotExist}
    end
    Note over PotService: PotEventReducer.reduce(departure_confirm_v1, 검증 포함)
    alt 검증 실패
      PotService--xClient: 201 {result: PotAlreadyClosed / NotAHost / AfterDepartureConfirmed / BeforeNow / NotInAvailableTimeRange}
    end
    alt 삭제·해산됨
      PotService--xClient: 201 {result: PotAlreadyClosed}
    else 이미 확정됨
      PotService--xClient: 201 {result: AfterDepartureConfirmed}
    end
    PotService->>PostgreSQL: UPDATE pot_room is_departure_confirmed=true
    PotService->>PostgreSQL: INSERT pot_event(departure_confirm_v1)
    PotService->>DelayCheckService: reserveIfEligible(pot, departureTime, tx)
    DelayCheckService->>PostgreSQL: SELECT route
    opt 노선의 delayCheckEnabled = true
      alt 출발 정류장·발송 정책 없음
        DelayCheckService--xClient: 500 (Delay check departure stop was not found / message policy is not initialized)
      else 정책 enabled
        DelayCheckService->>PostgreSQL: DELETE 후 INSERT fofo_chat_reservation(fofo-delay-check-request-v1)
      end
    end
  end
  Note over PotService,PostgreSQL: 500 이면 transaction 전체 rollback
  Note over Controller,BroadcastingService: ── 커밋 뒤 ──
  opt 지연 확인 예약이 생김
    PotService-)FofoService: reservationCreated$.next (타이머 등록)
  end
  PotService-)BroadcastingService: asyncBroadcastPotEvent(departure_confirm_v1, 참여자)
  PotService-)FofoService: send popo-departure-confirmed-v1
  PotService-)FofoService: delete 예약: departure-confirm-request, auto-archive-no-departure-confirm
  alt 택시 호출 리마인더 발송 시각이 이미 지남
    PotService-)FofoService: send popo-reminder-taxi-call-v1
  else
    PotService-)FofoService: reserve popo-reminder-taxi-call-v1
  end
  PotService-)FofoService: reserve popo-accounting-reminder-v1 (departure_time + offset)
  PotService-->>Client: 201 {result: OK}
```
