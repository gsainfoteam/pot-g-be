# GET /api/manager/v1/version

PGB-129 · 앱 버전 조회

```mermaid
sequenceDiagram
  autonumber
  actor Client
  participant Guard as ManagerGuard
  participant Controller as AppVersionManagerController
  participant AppVersionService

  Client->>Guard: GET /api/manager/v1/version
  Note over Client,Guard: ref: ManagerGuard — flow/manager-guards.md<br/>401 Token expired / Invalid token / Token not active / Authentication failed
  Guard->>Controller: 요청 전달
  Controller->>AppVersionService: getVersion()
  AppVersionService-->>Client: 200 캐시한 버전
```
