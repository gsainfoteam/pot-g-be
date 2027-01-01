# GET /api/manager/v1/audit-log

PGB-90 · 관리자 로그인과 변경 작업의 감사 로그 조회 (superadmin)

`page`는 0부터 시작하며 기본값은 0입니다. `size`는 1~100이며 기본값은 10입니다. `action`, `admin_email`, `target_type`, `target_id`를 함께 보내면 지정한 값을 모두 정확히 일치시키는 항목만 조회합니다.

```mermaid
sequenceDiagram
  autonumber
  actor Client
  participant Guard as ManagerGuard
  participant SuperAdminGuard
  participant Pipe as ValidationPipe
  participant Controller as AdminAuditLogController
  participant Service as AdminAuditLogService
  participant Repository as AdminAuditLogRepository
  participant PostgreSQL@{ "type": "database" }

  Client->>Guard: GET /api/manager/v1/audit-log
  Guard->>SuperAdminGuard: 인증된 관리자 확인
  Note over Guard,SuperAdminGuard: 인증 실패 401 / superadmin 권한 없음 403
  SuperAdminGuard->>Pipe: 쿼리 검증
  alt 검증 실패
    Pipe--xClient: 400
  end
  Pipe->>Controller: 요청 전달
  Controller->>Service: list(query)
  Service->>Repository: findPage(filters, page, size)
  Repository->>PostgreSQL: SELECT admin_audit_log ORDER BY created_at DESC, pk DESC
  Repository->>PostgreSQL: COUNT admin_audit_log (같은 필터)
  Repository-->>Service: items, total
  Service-->>Client: 200 {items, total, page, size}
```

항목은 `pk`, `admin_email`, `action`, `target_type`, `target_id`, `before`, `after`, `result`, `ip`, `created_at`을 반환합니다. IdP에서 확인된 로그인 시도와 인증·권한 가드를 통과한 변경 요청을 기록합니다. 성공한 수정은 변경 필드만, 삭제는 전체 삭제 전 상태, 생성과 팟 일괄 해산은 처리 결과를 담습니다.
