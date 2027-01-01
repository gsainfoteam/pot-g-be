# 예외 처리

PGB-129 · HTTP 는 AllExceptionsFilter 가 응답한다. WS 예외는 클라이언트에 전달되지 않는다

```mermaid
sequenceDiagram
  autonumber
  actor Client
  participant DTO as ValidationPipe
  participant UUID as ParseUUIDPipe
  participant Controller
  participant Filter as AllExceptionsFilter
  participant Gateway as WebsocketGateway
  participant WsHandler as WsExceptionsHandler
  participant Slack

  alt HTTP: 입력 검증 실패
    DTO->>Filter: throw BadRequestException
    Filter-->>Client: 400 Bad Request Exception
  else HTTP: potPk 가 UUID 아님
    UUID->>Filter: throw BadRequestException
    Filter-->>Client: 400 Validation failed (uuid is expected)
  else HTTP: HttpException
    Controller->>Filter: throw
    Filter-->>Client: status, {statusCode, message}
  else HTTP: 그 밖의 예외
    Controller->>Filter: throw
    Filter-)Slack: sendText (bug 채널, stack 포함)
    Filter-->>Client: 500 {message: An unexpected error occurred.}
  else WS 예외
    Gateway->>WsHandler: throw
    Note over WsHandler: client.emit('exception') 은 ws 라이브러리의 로컬 이벤트라 전송되지 않는다
    opt WsException 이 아님
      WsHandler->>WsHandler: 서버 로그
    end
    Note over Client: 응답 없음
  end
  Note over Gateway: main.ts 의 useGlobalFilters(WsExceptionFilter 포함)는 WS 게이트웨이에 적용되지 않는다
  Note over Filter,Slack: Slack webhook 설정이 없으면 stdout 으로 출력
```
