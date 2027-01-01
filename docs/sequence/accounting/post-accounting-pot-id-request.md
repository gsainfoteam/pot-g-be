# POST /api/v1/accounting/pot/:potPk/request

PGB-129 · 결제자의 정산 요청

```mermaid
sequenceDiagram
  autonumber
  actor Client
  participant Guard as UserGuard
  participant UUIDPipe as ParseUUIDPipe
  participant Pipe as ValidationPipe
  participant Controller as AccountingController
  participant AccountingService
  participant PotService
  participant UserBankRepository
  participant BroadcastingService
  participant FofoService
  participant PostgreSQL@{ "type": "database" }

  Client->>Guard: POST /api/v1/accounting/pot/:potPk/request
  Note over Client,Guard: ref: UserGuard — flow/auth-guards.md<br/>401 Token expired / Invalid token / Token not active / Authentication failed
  Guard->>UUIDPipe: potPk 검증
  alt potPk 가 UUID 아님
    UUIDPipe--xClient: 400 Validation failed (uuid is expected)
  end
  UUIDPipe->>Pipe: 본문 검증
  alt 필수 입력 누락 또는 금액, 계좌 정보, 대상자 배열 형식 오류
    Pipe--xClient: 400 Bad Request Exception
  end
  Pipe->>Controller: 요청 전달
  Controller->>AccountingService: requestAccounting(potPk, total_cost, cost_per_user, account_info, requested_user)
  alt |total - per × (요청 인원+1)| ≥ 5000
    AccountingService--xClient: 201 {result: CostPerUserMismatch}
  else 금액 음수
    AccountingService--xClient: 201 {result: CostCannotBeNegative}
  end
  AccountingService->>UserBankRepository: findByUserPk
  UserBankRepository->>PostgreSQL: SELECT user_bank
  rect rgba(120, 120, 120, 0.12)
    Note over AccountingService,PostgreSQL: transaction (DatabaseService.db.transaction)
    AccountingService->>PotService: lockPot(potPk, tx)
    PotService->>PostgreSQL: SELECT pot_room FOR UPDATE
    PotService->>PostgreSQL: SELECT pot_event (잠금 뒤 최신 상태 재생)
    alt 팟 없음
      AccountingService--xClient: 201 {result: PotNotExist}
    else 이미 정산 요청됨
      AccountingService--xClient: 201 {result: AlreadyRequested}
    end
    alt 계좌 없음 + use_exist_info
      AccountingService--xClient: 201 {result: AccountInfoNotSet}
    else 새 계좌를 사용
      Note over AccountingService: 400 Invalid bank_pk / Invalid account format
    else 기존 계좌 사용
      Note over AccountingService: 은행 캐시에 없으면 500 User bank's bank entity not found
    end
    Note over AccountingService: accounting_request_v1 reduce (검증 포함)
    alt 검증 실패
      AccountingService--xClient: 201 {result: PotAlreadyClosed / UserNotInPot / BeforeDeparture}
    else 출발 시간 미확정, 또는 requested_user 에 팟 밖 사용자
      AccountingService--xClient: 500 An unexpected error occurred.
    end
    Note over AccountingService: BeforeDeparture: 출발 시간 + 10분이 안 지남
    opt account_info.need_set
      alt 저장된 계좌 있음
        opt 계좌가 두 행 이상
          AccountingService->>PostgreSQL: DELETE user_bank (한 행만 남김)
        end
        AccountingService->>PostgreSQL: UPDATE user_bank
      else
        AccountingService->>PostgreSQL: INSERT user_bank
      end
    end
    AccountingService->>PostgreSQL: INSERT pot_event(accounting_request_v1)
    opt total_cost = 0 또는 요청 인원 0명
      AccountingService->>AccountingService: processConfirmAccounting(pot, req, tx)
      AccountingService->>PostgreSQL: INSERT pot_event(accounting_confirm_v1)
    end
  end
  Note over Controller,FofoService: ── 커밋 뒤 ──
  AccountingService-)BroadcastingService: asyncBroadcastPotEvent(accounting_request_v1)
  alt total_cost = 0 또는 요청 인원 0명
    AccountingService-)BroadcastingService: asyncBroadcastPotEvent(accounting_confirm_v1)
    Note over AccountingService: 완료 안내 및 해산 예약 — post-accounting-pot-id-confirm.md
  else
    AccountingService-)FofoService: send popo-accounting-request-v1
  end
  AccountingService-)FofoService: delete 예약 popo-accounting-reminder-v1
  AccountingService-->>Client: 201 {result: OK}
```
