# 앱 시작과 로그인

PGB-129 · 버전 확인부터 WS 인증까지의 클라이언트 권장 순서 (서버가 순서를 강제하지는 않는다)

```mermaid
sequenceDiagram
  autonumber
  actor App
  participant IdP as Infoteam IdP
  participant API as PotG REST
  participant WS as PotG WS

  App->>API: GET /api/v1/version
  API-->>App: 최소·최신 버전
  Note over App: 최소 버전 미만이면 업데이트 안내
  alt 저장된 refresh token 있음
    App->>API: POST /user/refresh {refresh_token}
    API-->>App: access_token (refresh token 은 그대로)
  else 없음, 또는 refresh 가 401
    App->>IdP: OAuth 로그인
    IdP-->>App: IdP access token
    App->>API: POST /user/login {token, device_id}
    API-->>App: access_token, refresh_token
    Note over API: 처음이면 사용자·기기 생성 (기기는 loggedIn=false)
  end
  App->>API: GET /user/info
  API-->>App: push_setting, accounting, terms
  opt 동의하지 않은 약관 있음
    App->>API: POST /user/consent
  end
  App->>API: POST /user/device {fcm_token, os, version}
  Note over App,API: 이걸 호출해야 기기가 loggedIn=true 가 되어 푸시를 받는다
  App->>API: GET /pot/me
  App->>WS: connect (/ws)
  WS-->>App: request_authorization
  App->>WS: authorization {access token}
  WS-->>App: authorization_res OK
```
