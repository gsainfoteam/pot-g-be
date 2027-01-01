# POST /api/manager/v1/pot/archive-zero-target

PGB-129 · 정산 대상이 0명인데 남아 있는 팟 일괄 해산

```mermaid
sequenceDiagram
  autonumber
  actor Client
  participant Guard as ManagerGuard
  participant Controller as AdminPotController
  participant AdminPotService
  participant PotRoomAdminRepository
  participant PotEventAdminRepository
  participant PotService
  participant PostgreSQL@{ "type": "database" }

  Client->>Guard: POST /api/manager/v1/pot/archive-zero-target
  Note over Client,Guard: ref: ManagerGuard — flow/manager-guards.md<br/>401 Token expired / Invalid token / Token not active / Authentication failed
  Guard->>Controller: 요청 전달
  Controller->>AdminPotService: archiveZeroTargetAccountingPots()
  AdminPotService->>PotRoomAdminRepository: findAllWithDeparture(activeOnly)
  PotRoomAdminRepository->>PostgreSQL: SELECT pot_room
  loop 미해산 팟
    AdminPotService->>PotEventAdminRepository: findEventsWithoutChat
    PotEventAdminRepository->>PostgreSQL: SELECT pot_event
    opt 정산 요청됨 + 남은 송금 대상 0명
      AdminPotService->>PotService: archivePot(pot) — flow/pot-archive.md
      Note over AdminPotService,PotService: 팟 행을 잠근 뒤 다시 읽고 해산에 성공한 경우만 집계
    end
  end
  AdminPotService-->>Client: 201 {archived_count, archived_pot_pks}
```
