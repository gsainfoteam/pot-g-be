# GET /api/v1/accounting/bank

PGB-129 · 은행 목록 (서버 시작 때 캐시한 값)

```mermaid
sequenceDiagram
  autonumber
  actor Client
  participant Guard as UserGuard
  participant Controller as AccountingController
  participant AccountingService

  Client->>Guard: GET /api/v1/accounting/bank
  Note over Client,Guard: ref: UserGuard — flow/auth-guards.md<br/>401 Token expired / Invalid token / Token not active / Authentication failed
  Guard->>Controller: 요청 전달
  Controller->>AccountingService: getBanks()
  Note over AccountingService: 메모리 캐시, DB 조회 없음
  AccountingService-->>Client: 200 은행 목록
```
