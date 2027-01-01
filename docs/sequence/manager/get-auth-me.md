# GET /api/manager/v1/auth/me

PGB-129 · 로그인한 매니저의 email 과 현재 role

```mermaid
sequenceDiagram
  autonumber
  actor Client
  participant Guard as ManagerGuard
  participant Controller as ManagerAuthController

  Client->>Guard: GET /api/manager/v1/auth/me
  Note over Client,Guard: ref: ManagerGuard — flow/manager-guards.md<br/>401 Token expired / Invalid token / Token not active / Authentication failed
  Guard->>Controller: 요청 전달
  Controller-->>Client: 200 {email, role}
```
