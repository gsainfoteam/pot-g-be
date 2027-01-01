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
    PotService->>PostgreSQL: 내 팟 조회, 미해산 팟마다
    loop 팟
      Note over PotService: user_leave_v1 검증 (post-pot-id-out.md 와 같은 규칙)
      alt 퇴장 불가 (미정산 등)
        PotService-->>UserService: result code
        Note over UserService: throw → 전체 rollback
        UserService--xClient: 201 {result: 퇴장 불가 사유}
      end
      PotService->>PostgreSQL: INSERT pot_event, DELETE user_pot_room, 필요시 방장 변경
      opt 마지막 인원
        PotService->>PotService: archivePot(pot, tx) — flow/pot-archive.md
      end
    end
    PotService-)BroadcastingService: asyncBroadcastPotEvent(user_leave_v1) × 팟 수
    UserService->>PostgreSQL: DELETE user_alarm_setting, user_bank, user_consent, refresh_token
    UserService->>PostgreSQL: UPDATE device loggedIn=false
    UserService->>PostgreSQL: UPDATE users is_deleted=true, name·email 비움
  end
  Note over UserService,BroadcastingService: broadcast 는 커밋 전에 예약되며 rollback 되어도 취소되지 않는다
  alt transaction 의 다른 오류
    UserService--xClient: 201 {result: UNKNOWN}
  end
  UserService->>BroadcastingService: disconnectUser(userId) (실패는 무시)
  UserService-->>Client: 201 {result: OK}
```
