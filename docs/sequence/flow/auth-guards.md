# 사용자 인증 (UserGuard)

PGB-129 · user-jwt. DB 조회 없이 토큰만 검증한다

```mermaid
sequenceDiagram
  autonumber
  actor Client
  participant Guard as UserGuard
  participant Strategy as UserJwtStrategy
  participant Controller

  Client->>Guard: Authorization: Bearer access token
  Guard->>Strategy: RS256 서명·만료 검증 (공개키는 flow/jwt-key-pair.md)
  alt 만료
    Guard--xClient: 401 Token expired
  else 서명·형식 오류
    Guard--xClient: 401 Invalid token
  else 아직 유효 전
    Guard--xClient: 401 Token not active
  else 토큰 없음 등
    Guard--xClient: 401 Authentication failed
  end
  Strategy-->>Guard: UserContext(userId, devicePk)
  Guard->>Controller: 요청 전달
```
