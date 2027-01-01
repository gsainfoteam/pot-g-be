# Access token 만료

PGB-129 · REST 는 401 뒤 재발급·재시도, WS 는 다음 메시지를 보낼 때 재인증을 요구받는다

```mermaid
sequenceDiagram
  autonumber
  actor App
  participant API as PotG REST
  participant WS as PotG WS

  App->>API: 아무 요청 (만료된 access token)
  API-->>App: 401 Token expired
  App->>API: POST /user/refresh {refresh_token}
  alt 성공
    API-->>App: access_token
    App->>API: 원래 요청 재시도
  else 401
    Note over App: 다시 로그인 — scenario/app-launch.md
  end

  Note over App,WS: WS 는 만료돼도 바로 끊기지 않고 이벤트를 계속 받는다
  App->>WS: send_chat 등 (만료 후 첫 메시지)
  WS-->>App: request_authorization (30초)
  Note over WS: 보낸 메시지와 새 이벤트를 대기열에 보관 (푸시 대체 없음)
  App->>API: POST /user/refresh
  API-->>App: access_token
  App->>WS: authorization {새 access token}
  WS-->>App: authorization_res OK
  WS-->>App: 대기하던 pot_event_receive
  WS->>WS: 대기하던 작업 실행
  WS-->>App: send_chat_res
  Note over WS: 알려진 문제(PGB-125): 실행한 작업을 비우지 않아<br/>다음 재인증 때 채팅이 중복될 수 있다
```
