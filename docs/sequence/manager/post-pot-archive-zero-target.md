# POST /api/manager/v1/pot/archive-zero-target

PGB-129 · 정산 대상이 0명인데 남아 있는 팟 일괄 해산

```mermaid
sequenceDiagram
  autonumber
  actor Client
  participant Guard as ManagerGuard
  participant Audit as AuditInterceptor
  participant Controller as AdminPotController
  participant AdminPotService
  participant PotRoomAdminRepository
  participant PotEventAdminRepository
  participant PotService
  participant PostgreSQL@{ "type": "database" }

  Client->>Guard: POST /api/manager/v1/pot/archive-zero-target
  Note over Client,Guard: ref: ManagerGuard — flow/manager-guards.md<br/>401 Token expired / Invalid token / Token not active / Authentication failed
  Guard->>Audit: 가드 통과
  Audit->>Controller: 요청 전달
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
  AdminPotService-->>Audit: {archived_count, archived_pot_pks}
  Audit->>PostgreSQL: INSERT admin_audit_log (pot_archive_zero_target, success, 해산 건수와 팟 pk 목록)
  Audit-->>Client: 201 {archived_count, archived_pot_pks}
  Note over Audit,PostgreSQL: 검증·처리 예외는 failure로 기록한 뒤 원래 오류를 전달. 기록 실패 시 요청 결과는 그대로 전달
```
