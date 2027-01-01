# 만료 refresh token 정리

PGB-129 · 매월 1일 0시

```mermaid
sequenceDiagram
  autonumber
  participant Cron
  participant Scheduler as RefreshTokenCleanupScheduler
  participant RefreshTokenRepository
  participant PostgreSQL@{ "type": "database" }

  Cron->>Scheduler: handleCron
  rect rgba(120, 120, 120, 0.12)
    Note over Scheduler,PostgreSQL: transaction (DatabaseService.db.transaction)
    Scheduler->>RefreshTokenRepository: deleteExpiredTokens
    RefreshTokenRepository->>PostgreSQL: DELETE refresh_token WHERE expires_at #lt; 지금
  end
  Note over Scheduler: 삭제 건수 로그, 실패는 로그만 남긴다
```
