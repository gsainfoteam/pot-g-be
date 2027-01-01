# 포포 예약 스케줄러

PGB-129 · DB 예약을 타이머로 복구하고 실행한다 (시작 시 + 5분마다)

```mermaid
sequenceDiagram
  autonumber
  participant Cron
  participant Scheduler as FofoSchedulerService
  participant FofoChatReservationRepository
  participant FofoService
  participant PostgreSQL@{ "type": "database" }
  participant Slack

  Cron->>Scheduler: handleCron (bootstrap, 0 */5 * * * *)
  Scheduler->>FofoChatReservationRepository: findAllScheduledBefore(지금 + 5분)
  FofoChatReservationRepository->>PostgreSQL: SELECT fofo_chat_reservation
  alt 조회·처리 실패
    Scheduler->>Slack: Fofo reservation timer recovery failed
  end
  Note over Scheduler: DB 에 없는 타이머는 해제
  loop 예약마다
    alt send_after 가 지남
      Scheduler->>FofoService: processReservedFofoChatReservation(pk)
      Note over FofoService: flow/fofo-reserved-delivery.md
    else 5분 이내
      Note over Scheduler: setTimeout 등록, 만료 시 같은 처리
    end
  end
  Scheduler->>FofoService: processPendingDeliveries()
  Cron->>Scheduler: handleDeliveryCron (*/10 * * * * *)
  Scheduler->>FofoService: processPendingDeliveries() (이전 실행 중이면 건너뜀)
```
