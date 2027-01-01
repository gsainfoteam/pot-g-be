# 예약 실행과 재시도 전달

PGB-129 · 예약을 이벤트와 delivery 로 원자적으로 바꾼 뒤, lease 를 잡고 전달한다

```mermaid
sequenceDiagram
  autonumber
  participant Scheduler as FofoSchedulerService
  participant FofoService
  participant PotService
  participant FofoChatDeliveryRepository
  participant BroadcastingService
  participant PostgreSQL@{ "type": "database" }
  actor Client
  participant FCM

  Scheduler->>FofoService: processReservedFofoChatReservation(pk)
  rect rgba(120, 120, 120, 0.12)
    Note over FofoService,PostgreSQL: transaction (DatabaseService.db.transaction)
    FofoService->>PostgreSQL: 팟 잠금(FOR UPDATE) 후 예약 잠금(SKIP LOCKED)
    Note over FofoService: 예약이 없거나 아직 이르면 종료
    alt 팟 해산·삭제 또는 발송 조건 불충족
      FofoService->>PostgreSQL: DELETE 예약
    else 발송
      Note over FofoService: disabled 면 메시지 생략 (자동 해산은 그대로 진행)
      FofoService->>PostgreSQL: INSERT pot_event(popo_chat_v1)
      opt auto-archive 유형
        FofoService->>PotService: archivePotInTransaction — flow/pot-archive.md
      end
      FofoService->>PostgreSQL: INSERT fofo_chat_delivery, DELETE 예약
    end
  end
  Note over Scheduler,FofoService: 발송 조건: 출발 확정 요청·미확정 해산은 미확정일 때<br/>정산 리마인더는 정산 요청 전, 지연 확인은 출발 전 + 노선 설정 켜짐
  FofoService->>FofoChatDeliveryRepository: claim(pk) (lease 5분)
  Note over FofoService,FofoChatDeliveryRepository: 이미 잡혀 있거나 없으면 종료
  Note over FofoService: 지연 확인이 꺼졌거나 만료면 전달 대상에서 제외
  loop event × 사용자
    FofoService->>BroadcastingService: broadcastReservedPotEvent(progress)
    alt 처음 보냄
      BroadcastingService->>PostgreSQL: progress 저장 (연결 있으면 ack, 없으면 push)
      BroadcastingService-)Client: pot_event_receive
    end
    alt popo_chat_v1 아님
      Note over BroadcastingService: done
    else ACK 받음
      Note over BroadcastingService: done
    else 10초 안 지남
      Note over BroadcastingService: 그 시각에 재시도
    else push
      BroadcastingService->>FCM: sendBulkPushNotification
      Note over BroadcastingService: 일시 실패한 기기만 60초 뒤 재시도, 영구 오류 토큰은 제외
    end
    BroadcastingService->>PostgreSQL: progress 저장 (lease 갱신)
  end
  alt 남은 작업 있음 (예외면 60초 뒤)
    FofoService->>FofoChatDeliveryRepository: finishAttempt(next_attempt_at)
  else 완료
    FofoService->>FofoChatDeliveryRepository: finishAttempt → DELETE delivery
  end
```
