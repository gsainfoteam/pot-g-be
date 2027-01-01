# POST /api/v1/accounting/me

PGB-129 · 내 정산 계좌 등록·변경

```mermaid
sequenceDiagram
  autonumber
  actor Client
  participant Guard as UserGuard
  participant Pipe as ValidationPipe
  participant Controller as AccountingController
  participant AccountingService
  participant UserBankRepository
  participant PostgreSQL@{ "type": "database" }

  Client->>Guard: POST /api/v1/accounting/me
  Note over Client,Guard: ref: UserGuard — flow/auth-guards.md<br/>401 Token expired / Invalid token / Token not active / Authentication failed
  Guard->>Pipe: 본문 검증
  alt bank_pk 또는 account 누락 또는 타입 오류, 빈 bank_pk
    Pipe--xClient: 400 Bad Request Exception
  end
  Pipe->>Controller: 요청 전달
  Controller->>AccountingService: changeAccounting(bank_pk, account)
  alt bank_pk 가 은행 캐시에 없음
    AccountingService--xClient: 400 Invalid bank_pk
  else 계좌가 숫자 5~20자리 아님
    AccountingService--xClient: 400 Invalid account format
  end
  AccountingService->>UserBankRepository: findByUserPk
  UserBankRepository->>PostgreSQL: SELECT user_bank
  rect rgba(120, 120, 120, 0.12)
    Note over AccountingService,PostgreSQL: transaction (DatabaseService.db.transaction)
    alt 기존 계좌 있음
      opt 계좌가 두 행 이상
        AccountingService->>PostgreSQL: DELETE user_bank (한 행만 남김)
      end
      AccountingService->>PostgreSQL: UPDATE user_bank
    else
      AccountingService->>PostgreSQL: INSERT user_bank
    end
  end
  AccountingService-->>Client: 201 {is_set: true, bank_short_name, account}
```
