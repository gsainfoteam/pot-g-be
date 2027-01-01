# GET /api/manager/v1/dashboard/status

PGB-129 · 현재 상태 요약

```mermaid
sequenceDiagram
  autonumber
  actor Client
  participant Guard as ManagerGuard
  participant Controller as AdminDashboardController
  participant AdminDashboardService
  participant WebsocketService
  participant AdminDashboardRepository
  participant PostgreSQL@{ "type": "database" }

  Client->>Guard: GET /api/manager/v1/dashboard/status
  Note over Client,Guard: ref: ManagerGuard — flow/manager-guards.md<br/>401 Token expired / Invalid token / Token not active / Authentication failed
  Guard->>Controller: 요청 전달
  Controller->>AdminDashboardService: getStatus()
  AdminDashboardService->>WebsocketService: getConnectedSessionStats()
  par 병렬 조회
    AdminDashboardService->>AdminDashboardRepository: 사용자(14일), 활성 팟(7일), 노선별 활성 팟, 포포 예약 수, 최근 신고(30일), 앱 버전
    AdminDashboardRepository->>PostgreSQL: SELECT
  end
  AdminDashboardService-->>Client: 200 {websocket(canDeploySafely = 연결 0개), users, activePots, ...}
```
