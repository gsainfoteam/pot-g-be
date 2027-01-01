# 퇴장·방장 변경·강퇴

PGB-129 · 인원이 바뀌는 상황과 막히는 조건

```mermaid
sequenceDiagram
  autonumber
  actor Host as 방장
  actor Member as 참여자
  participant Server as PotG

  alt 참여자 퇴장
    Member->>Server: POST /pot/:potPk/out
    Server-->>Host: user_leave_v1
  else 방장 퇴장
    Host->>Server: POST /pot/:potPk/out
    Server-->>Member: user_leave_v1 (host_changed_to = 새 방장)
  else 마지막 인원 퇴장
    Host->>Server: POST /pot/:potPk/out
    Server->>Server: 팟 해산, 예약 삭제 — flow/pot-archive.md
  else 강퇴
    Host->>Server: POST /pot/:potPk/kick {user_id}
    Server-->>Member: user_kick_v1
    Server-->>Host: user_kick_v1
  end
  Note over Host,Server: 출발 확정 뒤 정산 요청 전에는 퇴장 불가, 확정 뒤 강퇴 불가<br/>송금 확인이 안 된 대상자는 퇴장·강퇴 불가<br/>탈퇴도 모든 팟에 같은 퇴장 규칙을 적용한다 — user/post-user-withdraw.md<br/>송금 확인이 안 된 대상자가 남아 있으면 정산 요청자도 퇴장 불가 (NotYetPaymentCompleted)
```
