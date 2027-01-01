# 채팅방 진입과 동기화

PGB-129 · 현재 상태는 info, 과거 이벤트는 events, 이후는 WS. 재연결 때도 같다

```mermaid
sequenceDiagram
  autonumber
  actor App
  participant API as PotG REST
  participant WS as PotG WS

  App->>API: GET /pot/:potPk/info
  API-->>App: 노선, status, users_info, accounting_info
  App->>API: GET /pot/:potPk/events?starts_from={지금}&limit=50
  API-->>App: events (오래된 순)
  loop 위로 스크롤
    App->>API: GET events?starts_from={가장 오래된 timestamp}&except={그 id}&limit=50
    API-->>App: 이전 events
  end
  par 실시간 수신
    WS-->>App: pot_event_receive {request_id, body}
    App->>WS: pot_event_receive_res (같은 request_id)
    Note over App: 이벤트 id 로 중복 제거 후 화면에 반영<br/>상태가 바뀌는 이벤트면 info 를 다시 조회
  and 채팅 보내기
    App->>WS: send_chat {pot_pk, message}
    WS-->>App: pot_event_receive (chat_v1, 본인에게도)
    WS-->>App: send_chat_res
  end
  Note over App,API: 연결이 끊겼다가 돌아오면 끊긴 사이의 이벤트를 events 로 다시 받는다<br/>팟에서 나갔거나 강퇴됐으면 events·info 는 403
```
