# GET /health

PGB-129 · 헬스 체크 (/api 접두어 없음)

```mermaid
sequenceDiagram
  autonumber
  actor Client
  participant Controller as HealthController
  participant HealthCheckService
  participant DrizzleHealthIndicator
  participant MemoryHealthIndicator
  participant PostgreSQL@{ "type": "database" }

  Client->>Controller: GET /health
  Controller->>HealthCheckService: check()
  par
    HealthCheckService->>DrizzleHealthIndicator: pingCheck("database")
    DrizzleHealthIndicator->>PostgreSQL: SELECT 1 (timeout 1s)
  and
    HealthCheckService->>MemoryHealthIndicator: checkRSS(400MB)
  end
  alt 하나라도 실패
    HealthCheckService--xClient: 503 (Terminus 결과를 AllExceptionsFilter 가 변환)
  end
  HealthCheckService-->>Client: 200 {status: ok, info, details}
```
