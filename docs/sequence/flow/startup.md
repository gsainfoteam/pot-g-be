# 서버 시작과 종료

PGB-129 · 초기화, 캐시 적재, 예약 타이머 복구

```mermaid
sequenceDiagram
  autonumber
  participant Main as main.ts
  participant App as NestModules
  participant PostgreSQL@{ "type": "database" }
  participant IdP as Infoteam IdP
  participant FCM as Firebase
  participant Scheduler as FofoSchedulerService

  Main->>Main: initializeMetrics
  Main->>App: NestFactory.create
  par 모듈 초기화 (순서 보장 없음)
    App->>PostgreSQL: 연결 확인 (실패하면 종료)
    App->>PostgreSQL: 은행, 포포 메시지, 정류장·노선, 앱 버전 캐시
    App->>PostgreSQL: JWT 키 쌍 — flow/jwt-key-pair.md
    App->>IdP: GET /oauth/certs (실패하면 종료)
    App-)IdP: client_credentials 토큰 (기다리지 않음)
    alt FIREBASE_PROJECT_ID 있음
      App->>FCM: initializeApp (설정 누락이면 종료)
    else
      Note over App: FcmLocalService (로그만)
    end
  end
  App->>Scheduler: onApplicationBootstrap
  Scheduler->>PostgreSQL: 지난 예약 처리, 타이머 복구 — flow/fofo-reservation-scheduler.md
  Main->>Main: ValidationPipe, filter, WsAdapter, /docs(APP_ENV=stg)
  Main->>App: listen(3000)
  Note over Main,App: /api 밖의 경로는 admin/dist 정적 파일
  Note over App,Scheduler: 종료 시: 타이머 해제 후 진행 중 작업 대기, WS 연결 close, DB pool 종료
```
