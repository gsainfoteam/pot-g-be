# POST /api/v1/user/withdraw

PGB-129 · 회원 탈퇴. 모든 팟에서 퇴장시키고 개인정보를 지운 뒤 WS 를 끊는다

```mermaid
sequenceDiagram
  autonumber
  actor Client
  participant Guard as UserGuard
  participant Controller as UserController
  participant UserService
  participant PotService
  participant BroadcastingService
  participant PostgreSQL@{ "type": "database" }

  Client->>Guard: POST /api/v1/user/withdraw
  Note over Client,Guard: ref: UserGuard — flow/auth-guards.md<br/>401 Token expired / Invalid token / Token not active / Authentication failed
  Guard->>Controller: 요청 전달
  Controller->>UserService: withdraw(userCtx)
  rect rgba(120, 120, 120, 0.12)
    Note over UserService,PostgreSQL: transaction (DatabaseService.db.transaction)
    UserService->>PotService: leaveUserFromAllPot(userId, tx)
    PotService->>PostgreSQL: 같은 트랜잭션에서 사용자의 팟 목록 조회
    loop 미해산 팟 (pk 오름차순)
      PotService->>PostgreSQL: SELECT pot_room FOR UPDATE, 이후 SELECT pot_event
      Note over PotService: 이미 해산됐거나 사용자가 나갔으면 건너뜀
      Note over PotService: user_leave_v1 검증 (post-pot-id-out.md 와 같은 규칙)
      alt 퇴장 불가 (미정산 등)
        PotService-->>UserService: result code
        Note over UserService: throw → 전체 rollback
        UserService--xClient: 201 {result: 퇴장 불가 사유}
      end
      PotService->>PostgreSQL: INSERT pot_event, DELETE user_pot_room, 필요시 방장 변경
      opt 마지막 인원
        PotService->>PotService: archivePotInTransaction(pot, tx) — flow/pot-archive.md
      end
    end
    UserService->>PostgreSQL: DELETE user_alarm_setting, user_bank, user_consent, refresh_token
    UserService->>PostgreSQL: UPDATE device loggedIn=false
    UserService->>PostgreSQL: UPDATE users is_deleted=true, name·email 비움
  end
  alt transaction 의 다른 오류
    UserService--xClient: 201 {result: UNKNOWN}
  end
  Note over UserService,BroadcastingService: ── 커밋 뒤 ──
  UserService->>PotService: broadcastLeave(leave) × 퇴장한 팟 수
  PotService-)BroadcastingService: asyncBroadcastPotEvent(user_leave_v1, 해산 시 archive_v1 이어서)
  UserService->>BroadcastingService: disconnectUser(userId) (실패는 무시)
  UserService-->>Client: 201 {result: OK}
```
