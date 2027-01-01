# 팟 한 건의 전체 흐름

PGB-129 · 생성부터 해산까지. 포포 메시지 시각은 DB 의 정책(offset) 을 따른다

```mermaid
sequenceDiagram
  autonumber
  actor Host as 방장
  actor Member as 참여자
  participant Server as PotG
  participant Popo as 포포(예약·메시지)

  Host->>Server: POST /pot/create
  Server->>Popo: 출발 확정 요청, 미확정 자동 해산 예약
  Member->>Server: POST /pot/:potPk/in
  Server-->>Host: user_in_v1
  Note over Host,Member: 채팅으로 시간 조율 — scenario/chat-room-sync.md
  Popo-->>Host: 출발 확정 요청
  alt ends_at 기준 시각까지 미확정
    Popo->>Server: 자동 해산
    Server-->>Host: archive_v1
    Server-->>Member: archive_v1
  else 방장이 확정
    Host->>Server: POST departure/confirm {departure_time}
    Server-->>Member: departure_confirm_v1
    Server->>Popo: 위 두 예약 삭제, 정산 리마인더 예약
    Popo-->>Member: 출발 확정 안내, 택시 호출 리마인더
    opt 노선의 지연 확인이 켜짐
      Popo-->>Member: 출발 전 지연 확인 요청
    end
    Note over Host,Member: 출발 시간 + 10분 뒤부터 정산 요청 가능
    Popo-->>Host: 정산 리마인더 (아직 요청이 없으면)
    Member->>Server: POST accounting/pot/:potPk/request (결제자, 누구나 가능)
    Server-->>Host: accounting_request_v1
    Popo-->>Host: 정산 요청 메시지
    loop 송금 대상이 남아 있는 동안
      Host-->>Member: 앱 밖에서 송금
      Member->>Server: POST accounting/pot/:potPk/confirm (결제자가 표시)
      Server-->>Host: accounting_confirm_v1
    end
    Server->>Popo: 정산 완료 안내, 자동 해산 예약
    Popo->>Server: 자동 해산
    Server-->>Host: archive_v1
    Server-->>Member: archive_v1
  end
```
