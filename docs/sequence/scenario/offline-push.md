# 오프라인·ACK 누락과 푸시

PGB-129 · 연결이 없거나 ACK 가 없으면 FCM 으로 알리고, 앱은 다시 동기화한다

```mermaid
sequenceDiagram
  autonumber
  actor App
  participant WS as PotG WS
  participant Server as BroadcastingService
  participant FCM

  Note over Server: 팟 이벤트 발생
  alt WS 연결 없음
    Server->>FCM: push (채팅·포포·입장·퇴장·강퇴만)
  else 연결됨
    Server->>WS: pot_event_receive
    WS-->>App: pot_event_receive
    alt 10초 안에 pot_event_receive_res
      App->>WS: pot_event_receive_res
    else ACK 없음
      Server->>FCM: push (채팅·포포·입장·퇴장·강퇴만)
    end
  end
  FCM-->>App: 알림 (deepLink /chat/:potPk)
  Note over App: 알림을 누르면 채팅방으로 이동<br/>scenario/chat-room-sync.md
  Note over Server: 출발 확정·정산·해산 이벤트는 푸시가 없다 (함께 보내는 포포 메시지로 알게 됨)<br/>미인증 연결은 대기열에만 쌓고 푸시하지 않는다
```
