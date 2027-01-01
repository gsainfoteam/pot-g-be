# WebSocket 연결과 인증 (/ws)

PGB-129 · 연결 후 30초 안에 authorization 을 보내야 한다. 토큰이 만료되면 다시 요청한다

```mermaid
sequenceDiagram
  autonumber
  actor Client
  participant Gateway as WebsocketGateway
  participant WebsocketService
  participant UserAuthService
  participant UserRepository
  participant PostgreSQL@{ "type": "database" }

  Client->>Gateway: connect
  Gateway->>WebsocketService: addClient
  WebsocketService-->>Client: request_authorization {authorization_until}
  Note over WebsocketService: 35초 뒤에도 미인증이면 연결 종료
  Client->>Gateway: authorization {request_id, body.authorization}
  Gateway->>WebsocketService: authorization
  alt 이미 인증됨
    WebsocketService-->>Client: authorization_res OK
  else
    alt 모르는 request_id
      Note over WebsocketService: WsException(Unknown message) — 클라이언트에는 응답 없음
    end
    WebsocketService->>UserAuthService: validateAccessToken
    Note over UserAuthService: 검증 실패는 UnauthorizedException — 서버 로그만, 응답 없음
    WebsocketService->>UserRepository: isWithdrawn
    UserRepository->>PostgreSQL: SELECT users.is_deleted
    alt 탈퇴한 사용자
      Note over WebsocketService: WsException(Withdrawn user) — 응답 없음
    end
    Note over WebsocketService: 기한이 지났으면 실패
    WebsocketService-->>Client: authorization_res OK
    WebsocketService-->>Client: 대기 중이던 pot_event_receive (10ms 간격)
    WebsocketService->>WebsocketService: 대기 중이던 send_chat / ACK 실행
    Note over WebsocketService: 대기열을 비우고 순서대로 한 번씩 실행, 하나가 실패해도 나머지는 실행
  end
  opt 이후 메시지 수신 시 access token 만료
    WebsocketService-->>Client: request_authorization (다시 30초)
    Note over WebsocketService: 그 메시지는 대기열에 보관
  end
  Client->>Gateway: disconnect
  Gateway->>WebsocketService: deleteClient
```
