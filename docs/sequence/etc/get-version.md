# GET /api/v1/version

PGB-129 · 앱 최소·최신 버전 (인증 없음, 캐시)

```mermaid
sequenceDiagram
  autonumber
  actor Client
  participant Controller as AppVersionController
  participant AppVersionService

  Client->>Controller: GET /api/v1/version
  Controller->>AppVersionService: getVersion()
  Note over AppVersionService: 메모리 캐시, DB 조회 없음
  AppVersionService-->>Client: 200 {ios_min_version, ios_latest_version, aos_min_version, aos_latest_version}
```
