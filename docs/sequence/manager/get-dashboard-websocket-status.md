# GET /api/manager/v1/dashboard/websocket-status

PGB-129 · WS 연결 수 (메모리)

```mermaid
sequenceDiagram
  autonumber
  actor Client
  participant Guard as ManagerGuard
  participant Controller as AdminDashboardController
  participant AdminDashboardService
  participant WebsocketService

  Client->>Guard: GET /api/manager/v1/dashboard/websocket-status
  Note over Client,Guard: ref: ManagerGuard — flow/manager-guards.md<br/>401 Token expired / Invalid token / Token not active / Authentication failed
  Guard->>Controller: 요청 전달
  Controller->>AdminDashboardService: getWebsocketStatus()
  AdminDashboardService->>WebsocketService: getConnectedSessionStats()
  AdminDashboardService-->>Client: 200 {totalConnections, authorizedConnections, uniqueUsers, canDeploySafely}
```
