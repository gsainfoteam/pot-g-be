# GET /api/manager/v1/dashboard/stats

PGB-129 · 기간별 통계

```mermaid
sequenceDiagram
  autonumber
  actor Client
  participant Guard as ManagerGuard
  participant Controller as AdminDashboardController
  participant AdminDashboardService
  participant AdminDashboardRepository
  participant PostgreSQL@{ "type": "database" }

  Client->>Guard: GET /api/manager/v1/dashboard/stats
  Note over Client,Guard: ref: ManagerGuard — flow/manager-guards.md<br/>401 Token expired / Invalid token / Token not active / Authentication failed
  Guard->>Controller: 요청 전달
  Controller->>AdminDashboardService: getStats(from, to)
  Note over AdminDashboardService: YYYY-MM-DD 는 KST 하루의 시작/끝, 해석 못 하는 값은 무시
  par 병렬 조회
    AdminDashboardService->>AdminDashboardRepository: 매칭 요약, 인원 분포, 시간·요일·노선별 생성 수, 월별 가입·신고
    AdminDashboardRepository->>PostgreSQL: SELECT 집계
  end
  Note over AdminDashboardService: matchingRate 계산, 빈 시간·요일·인원은 0
  AdminDashboardService-->>Client: 200 통계
```
