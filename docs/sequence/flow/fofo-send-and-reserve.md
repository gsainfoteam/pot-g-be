# 포포 메시지 즉시 발송·예약·취소

PGB-129 · 팟/정산 서비스가 부르는 FofoService 의 비동기 작업

```mermaid
sequenceDiagram
  autonumber
  participant Caller as PotService_AccountingService
  participant FofoService
  participant FofoChatReservationRepository
  participant Scheduler as FofoSchedulerService
  participant BroadcastingService
  participant PostgreSQL@{ "type": "database" }

  Note over Caller,FofoService: 모두 비동기. 실패는 로그만 남고 요청은 성공한다
  alt 즉시 발송
    Caller-)FofoService: asyncSendFofoChatMsgToPotRoom
    Note over FofoService: 템플릿이 disabled 면 종료
    FofoService->>PostgreSQL: INSERT pot_event(popo_chat_v1)
    FofoService-)BroadcastingService: asyncBroadcastPotEvent — flow/pot-event-broadcast.md
  else 예약
    Caller-)FofoService: asyncReserveFofoChatMsg(FromAnchor)
    Note over FofoService: FromAnchor 는 anchor + offset, 지났으면 1초 뒤
    FofoService->>FofoChatReservationRepository: insert
    FofoChatReservationRepository->>PostgreSQL: INSERT fofo_chat_reservation
    FofoService-)Scheduler: reservationCreated$
    Note over Scheduler: 5분 이내면 타이머 등록
  else 취소
    Caller-)FofoService: asyncDeleteFofoChatReservation(type, potPk)
    FofoService->>PostgreSQL: DELETE fofo_chat_reservation
    FofoService-)Scheduler: reservationsCancelled$
    Note over Scheduler: 타이머 해제
  end
```
