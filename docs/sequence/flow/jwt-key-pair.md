# JWT 키 쌍

PGB-129 · DB 에서 읽고, 없으면 만들어 저장한 뒤 메모리에 캐시한다

```mermaid
sequenceDiagram
  autonumber
  participant Caller as 호출자
  participant KeyPairService
  participant JwtKeyPairRepository
  participant PostgreSQL@{ "type": "database" }

  Caller->>KeyPairService: getKeyPair()
  alt 메모리에 없음
    KeyPairService->>JwtKeyPairRepository: getKeyPair
    JwtKeyPairRepository->>PostgreSQL: SELECT jwt_key_pair LIMIT 1
    opt 저장된 키 없음
      Note over KeyPairService: RSA 2048 생성
      KeyPairService->>JwtKeyPairRepository: saveKeyPair
      JwtKeyPairRepository->>PostgreSQL: INSERT jwt_key_pair
    end
  end
  KeyPairService-->>Caller: {publicKey, privateKey}
  Note over Caller,KeyPairService: 부팅 때 JWT strategy factory 가 처음 호출한다
```
