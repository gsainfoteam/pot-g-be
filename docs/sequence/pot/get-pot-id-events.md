# GET /api/v1/pot/:potPk/events

PGB-129 · 팟 이벤트(채팅 포함) 페이지 조회

```mermaid
sequenceDiagram
  autonumber
  actor Client
  participant Guard as UserGuard
  participant Pipe as ValidationPipe
  participant Controller as PotController
  participant PotService
  participant UserPotRoomRepository
  participant PotEventRepository
  participant PostgreSQL@{ "type": "database" }

  Client->>Guard: GET /api/v1/pot/:potPk/events
  Note over Client,Guard: ref: UserGuard — flow/auth-guards.md<br/>401 Token expired / Invalid token / Token not active / Authentication failed
  Guard->>Pipe: 요청 검증
  alt 검증 실패 (limit 0~50, starts_from·except ≥ 0)
    Pipe--xClient: 400 (class-validator 메시지)
  end
  Pipe->>Controller: 요청 전달
  Controller->>PotService: getPotEvents(potPk, limit, starts_from, except)
  PotService->>UserPotRoomRepository: existsByPotRoomFkAndUserFk
  UserPotRoomRepository->>PostgreSQL: SELECT count user_pot_room
  alt 팟에 없음 (없는 팟 포함)
    PotService--xClient: 403 User not in pot
  end
  PotService->>PotEventRepository: getEventsByPotPkWithLimit(potPk, starts_from, limit)
  PotEventRepository->>PostgreSQL: SELECT pot_event (timestamp ≤ starts_from) DESC LIMIT
  Note over PotService: 첫 항목 id 가 except 면 제거, 오래된 순으로 뒤집음
  PotService-->>Client: 200 {events}
```
