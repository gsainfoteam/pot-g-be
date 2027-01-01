# WS send_chat

PGB-129 · 채팅 저장 후 참여자에게 전달

```mermaid
sequenceDiagram
  autonumber
  actor Client
  participant Gateway as WebsocketGateway
  participant WebsocketService
  participant UserRepository
  participant PotService
  participant BroadcastingService
  participant PostgreSQL@{ "type": "database" }

  Client->>Gateway: send_chat {request_id, pot_pk, message}
  alt 등록되지 않은 연결
    Note over Gateway: WsException(Client not found) — 클라이언트에는 응답 없음
  else 인증 필요
    Note over Gateway: 대기열에 넣고 인증 뒤 실행 — flow/ws-connection.md
  end
  Gateway->>WebsocketService: sendChat
  opt 이름 캐시 없음
    WebsocketService->>UserRepository: getUserProfileByPk
    UserRepository->>PostgreSQL: SELECT users
  end
  WebsocketService->>PotService: saveChat
  rect rgba(120, 120, 120, 0.12)
    Note over PotService,PostgreSQL: transaction (DatabaseService.db.transaction)
    PotService->>PostgreSQL: SELECT pot_room FOR UPDATE
    PotService->>PostgreSQL: SELECT pot_event (채팅 제외) 후 reduce
    alt PotNotExist / PotAlreadyClosed / UserNotInPot
      PotService-->>WebsocketService: result code
      WebsocketService-->>Client: send_chat_res {response_code: 400, result}
    end
    PotService->>PostgreSQL: INSERT pot_event(chat_v1)
  end
  Note over PotService,BroadcastingService: ── 커밋 뒤 ──
  PotService-)BroadcastingService: asyncBroadcastPotEvent(chat_v1, 참여자, 팟 이름, 보낸 사람)
  Note over BroadcastingService: flow/pot-event-broadcast.md
  WebsocketService-->>Client: send_chat_res OK
```
