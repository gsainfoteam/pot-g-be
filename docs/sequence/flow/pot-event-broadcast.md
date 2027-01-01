# 팟 이벤트 전달 (WS → ACK → FCM)

PGB-129 · 모든 팟 이벤트가 공유하는 전달 흐름

```mermaid
sequenceDiagram
  autonumber
  participant Producer as PotService_등
  participant BroadcastingService
  participant WebsocketService
  actor Client
  participant DeviceRepository
  participant PostgreSQL@{ "type": "database" }
  participant FcmService
  participant FCM

  Producer-)BroadcastingService: asyncBroadcastPotEvent(event, userPks)
  Note over Producer,BroadcastingService: 비동기. 실패는 로그만 남는다. userPks 가 비면 아무것도 안 함
  loop 사용자마다
    BroadcastingService->>WebsocketService: findClientByUserId
    alt 연결 없음
      Note over BroadcastingService: 푸시 대상에 추가
    else 연결은 있으나 미인증
      Note over BroadcastingService: 메시지 대기열에 추가 (푸시 없음)
    else 인증된 연결
      BroadcastingService-)Client: pot_event_receive {request_id}
      Client-)WebsocketService: pot_event_receive_res (같은 request_id)
      Note over BroadcastingService: 10초 뒤 ACK 확인, 없으면 푸시
    end
  end
  alt 푸시 대상 event: chat_v1, popo_chat_v1, user_in_v1, user_leave_v1, user_kick_v1
    BroadcastingService->>DeviceRepository: findFcmTokensByUserFks
    DeviceRepository->>PostgreSQL: SELECT device (loggedIn), user_alarm_setting
    Note over BroadcastingService: 토큰이 있고 설정이 켜진 기기만<br/>채팅·포포는 chatPush, 입퇴장·강퇴는 potInOutPush
    BroadcastingService->>FcmService: sendBulkPushNotification (deepLink /chat/:potPk)
    FcmService->>FCM: sendEachForMulticast
    Note over BroadcastingService,FCM: 실패는 로그만 남긴다
  else 그 밖의 event
    Note over BroadcastingService: 푸시 없음
  end
```
