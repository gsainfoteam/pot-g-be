# API 시퀀스 다이어그램

각 API의 처리 흐름(가드, 요청 검증, 트랜잭션, 외부 호출, 비동기 알림, 에러 분기)을 Mermaid 시퀀스 다이어그램으로 남깁니다. 기준은 명세가 아니라 **실제 구현**입니다.

## 목록

### scenario — 상황별 흐름 (여러 API·WS 를 묶어서)

| 파일 | 내용 |
| --- | --- |
| [앱 시작과 로그인](scenario/app-launch.md) | 버전 확인부터 WS 인증까지의 클라이언트 권장 순서 (서버가 순서를 강제하지는 않는다) |
| [Access token 만료](scenario/token-expiry.md) | REST 는 401 뒤 재발급·재시도, WS 는 다음 메시지를 보낼 때 재인증을 요구받는다 |
| [채팅방 진입과 동기화](scenario/chat-room-sync.md) | 현재 상태는 info, 과거 이벤트는 events, 이후는 WS. 재연결 때도 같다 |
| [오프라인·ACK 누락과 푸시](scenario/offline-push.md) | 연결이 없거나 ACK 가 없으면 FCM 으로 알리고, 앱은 다시 동기화한다 |
| [팟 한 건의 전체 흐름](scenario/pot-lifecycle.md) | 생성부터 해산까지. 포포 메시지 시각은 DB 의 정책(offset) 을 따른다 |
| [퇴장·방장 변경·강퇴](scenario/member-change.md) | 인원이 바뀌는 상황과 막히는 조건 |

### flow — 여러 API 가 공유하는 흐름, WebSocket, 스케줄러

| 파일 | 내용 |
| --- | --- |
| [사용자 인증 (UserGuard)](flow/auth-guards.md) | user-jwt. DB 조회 없이 토큰만 검증한다 |
| [예외 처리](flow/error-handling.md) | HTTP 는 AllExceptionsFilter 가 응답한다. WS 예외는 클라이언트에 전달되지 않는다 |
| [포포 예약 스케줄러](flow/fofo-reservation-scheduler.md) | DB 예약을 타이머로 복구하고 실행한다 (시작 시 + 5분마다) |
| [예약 실행과 재시도 전달](flow/fofo-reserved-delivery.md) | 예약을 이벤트와 delivery 로 원자적으로 바꾼 뒤, lease 를 잡고 전달한다 |
| [포포 메시지 즉시 발송·예약·취소](flow/fofo-send-and-reserve.md) | 팟/정산 서비스가 부르는 FofoService 의 비동기 작업 |
| [JWT 키 쌍](flow/jwt-key-pair.md) | DB 에서 읽고, 없으면 만들어 저장한 뒤 메모리에 캐시한다 |
| [관리자 인증·권한 (ManagerGuard, SuperAdminGuard)](flow/manager-guards.md) | role 은 토큰이 아니라 DB 의 현재 값을 쓴다 |
| [팟 해산](flow/pot-archive.md) | 팟 행을 잠그고 해산을 저장한 뒤 커밋 후 전달 |
| [팟 이벤트 전달 (WS → ACK → FCM)](flow/pot-event-broadcast.md) | 모든 팟 이벤트가 공유하는 전달 흐름 |
| [만료 refresh token 정리](flow/refresh-token-cleanup.md) | 매월 1일 0시 |
| [서버 시작과 종료](flow/startup.md) | 초기화, 캐시 적재, 예약 타이머 복구 |
| [WebSocket 연결과 인증 (/ws)](flow/ws-connection.md) | 연결 후 30초 안에 authorization 을 보내야 한다. 토큰이 만료되면 다시 요청한다 |
| [WS send_chat](flow/ws-send-chat.md) | 팟을 잠근 뒤 보낸 사람의 참여 여부 확인과 채팅 저장 |

### user — /api/v1/user

| 파일 | 내용 |
| --- | --- |
| [GET /api/v1/user/info](user/get-user-info.md) | 내 정보, 푸시 설정, 정산 계좌, 약관 동의 |
| [POST /api/v1/user/consent](user/post-user-consent.md) | 약관 동의 추가 (이미 동의한 항목은 건너뜀) |
| [POST /api/v1/user/device](user/post-user-device.md) | FCM 토큰 등 기기 정보를 갱신하고 로그인 상태로 표시 |
| [POST /api/v1/user/login](user/post-user-login.md) | IdP 토큰 로그인. 처음이면 사용자/기기를 만들고 토큰을 발급한다 |
| [POST /api/v1/user/logout](user/post-user-logout.md) | refresh token 삭제, 기기 로그아웃 |
| [POST /api/v1/user/push](user/post-user-push.md) | 기기의 푸시 알림 설정 변경 |
| [POST /api/v1/user/refresh](user/post-user-refresh.md) | opaque refresh token 으로 access token 재발급 |
| [POST /api/v1/user/withdraw](user/post-user-withdraw.md) | 팟을 pk 순으로 잠가 퇴장과 개인정보 삭제를 처리하고 커밋 뒤 WS 연결 종료 |

### pot — /api/v1/pot

| 파일 | 내용 |
| --- | --- |
| [GET /api/v1/pot/:potPk/events](pot/get-pot-id-events.md) | 팟 이벤트(채팅 포함) 페이지 조회 |
| [GET /api/v1/pot/:potPk/info](pot/get-pot-id-info.md) | 참여자용 팟 상세 (정산 정보 포함) |
| [GET /api/v1/pot/:potPk/overview](pot/get-pot-id-overview.md) | 참여 전에도 볼 수 있는 팟 요약 |
| [GET /api/v1/pot/me](pot/get-pot-me.md) | 내가 속한 팟 목록 (진행 중 / 해산됨) |
| [POST /api/v1/pot/create](pot/post-pot-create.md) | 팟 생성. 생성자가 방장이 되고 포포 메시지를 예약한다 |
| [POST /api/v1/pot/:potPk/departure/confirm](pot/post-pot-id-departure-confirm.md) | 팟을 잠근 뒤 현재 방장과 확정 여부를 확인하고 포포 예약 갱신 |
| [POST /api/v1/pot/:potPk/in](pot/post-pot-id-in.md) | 팟을 잠근 뒤 정원과 중복 참여 확인 |
| [POST /api/v1/pot/:potPk/kick](pot/post-pot-id-kick.md) | 팟을 잠근 뒤 방장 권한과 대상자의 참여 여부 확인 (body user_id 필수, UUID) |
| [POST /api/v1/pot/:potPk/out](pot/post-pot-id-out.md) | 퇴장, 방장 변경, 마지막 인원 퇴장 시 해산을 같은 트랜잭션에서 처리 |
| [POST /api/v1/pot/:potPk/report](pot/post-pot-id-report.md) | 팟 참여자 신고. DB 저장 후 Slack report 채널 알림 |

### accounting — /api/v1/accounting

| 파일 | 내용 |
| --- | --- |
| [GET /api/v1/accounting/bank](accounting/get-accounting-bank.md) | 은행 목록 (서버 시작 때 캐시한 값) |
| [POST /api/v1/accounting/me](accounting/post-accounting-me.md) | 내 정산 계좌 등록·변경 |
| [POST /api/v1/accounting/pot/:potPk/confirm](accounting/post-accounting-pot-id-confirm.md) | 팟을 잠근 뒤 송금 상태를 갱신하고 전원 완료면 자동 해산 예약 |
| [POST /api/v1/accounting/pot/:potPk/request](accounting/post-accounting-pot-id-request.md) | 팟을 잠근 뒤 중복 요청 여부 확인. 0원 또는 대상자가 없으면 같은 트랜잭션에서 완료 |

### discovery — /api/v1/discovery

| 파일 | 내용 |
| --- | --- |
| [GET /api/v1/discovery/list](discovery/get-discovery-list.md) | 참여 가능한 팟 검색 (인증 없음) |
| [GET /api/v1/discovery/route](discovery/get-discovery-route.md) | 삭제되지 않은 노선 목록 (인증 없음, 캐시) |
| [GET /api/v1/discovery/stop](discovery/get-discovery-stop.md) | 정류장 목록 (인증 없음, 캐시) |

### etc — 버전, 헬스 체크

| 파일 | 내용 |
| --- | --- |
| [GET /health](etc/get-health.md) | 헬스 체크 (/api 접두어 없음) |
| [GET /api/v1/version](etc/get-version.md) | 앱 최소·최신 버전 (인증 없음, 캐시) |

### manager — /api/manager/v1 (관리자)

| 파일 | 내용 |
| --- | --- |
| [DELETE /api/manager/v1/admin-account/:pk](manager/delete-admin-account-id.md) | 관리자 계정 삭제 (superadmin) |
| [GET /api/manager/v1/admin-account](manager/get-admin-account.md) | 관리자 계정 목록 |
| [GET /api/manager/v1/audit-log](manager/get-audit-log.md) | 관리자 감사 로그 필터 및 페이지 조회 (superadmin) |
| [GET /api/manager/v1/auth/me](manager/get-auth-me.md) | 로그인한 매니저의 email 과 현재 role |
| [GET /api/manager/v1/dashboard/stats](manager/get-dashboard-stats.md) | 기간별 통계 |
| [GET /api/manager/v1/dashboard/status](manager/get-dashboard-status.md) | 현재 상태 요약 |
| [GET /api/manager/v1/dashboard/websocket-status](manager/get-dashboard-websocket-status.md) | WS 연결 수 (메모리) |
| [GET /api/manager/v1/fofo-message-status/reservations](manager/get-fofo-message-status-reservations.md) | 예약된 포포 메시지 (지난 것은 overdue) |
| [GET /api/manager/v1/fofo-message-status/sent](manager/get-fofo-message-status-sent.md) | 발송된 포포 메시지 이력 |
| [GET /api/manager/v1/fofo-messages](manager/get-fofo-messages.md) | 포포 메시지 설정 목록 |
| [GET /api/manager/v1/pot/active](manager/get-pot-active.md) | 미해산 팟 목록 |
| [GET /api/manager/v1/pot/:pk/chat](manager/get-pot-id-chat.md) | 신고된 팟의 채팅 열람. 열람 기록을 남긴다 |
| [GET /api/manager/v1/pot/:pk](manager/get-pot-id.md) | 팟 상세 (채팅 제외 이벤트 이력 포함) |
| [GET /api/manager/v1/pot/overdue](manager/get-pot-overdue.md) | 출발 예정 시각이 하루 넘게 지난 미해산 팟 |
| [GET /api/manager/v1/pot](manager/get-pot.md) | 전체 팟 목록 |
| [GET /api/manager/v1/route/stop](manager/get-route-stop.md) | 정류장 목록 |
| [GET /api/manager/v1/route](manager/get-route.md) | 노선 목록 (삭제 포함, DB 직접 조회) |
| [GET /api/manager/v1/user/:pk/pots](manager/get-user-id-pots.md) | 사용자가 참여했던 팟 (퇴장·강퇴 포함) |
| [GET /api/manager/v1/user/:pk](manager/get-user-id.md) | 사용자 상세와 기기 목록 |
| [GET /api/manager/v1/user](manager/get-user.md) | 사용자 검색 목록 |
| [GET /api/manager/v1/version](manager/get-version.md) | 앱 버전 조회 |
| [PATCH /api/manager/v1/admin-account/:pk](manager/patch-admin-account-id.md) | 관리자 role 변경 (superadmin) |
| [PATCH /api/manager/v1/fofo-messages/:type](manager/patch-fofo-messages-type.md) | 포포 문구·발송 여부·발송 시점 변경 후 캐시 갱신 |
| [PATCH /api/manager/v1/route/:pk/delay-check](manager/patch-route-id-delay-check.md) | 노선의 지연 확인 알림 켜기·끄기 |
| [PATCH /api/manager/v1/route/:pk/deleted](manager/patch-route-id-deleted.md) | 노선 삭제·복구 (soft delete) |
| [PATCH /api/manager/v1/route/:pk](manager/patch-route-id.md) | 노선 이름 변경 |
| [PATCH /api/manager/v1/route/stop/:pk](manager/patch-route-stop-id.md) | 정류장 수정 |
| [PATCH /api/manager/v1/version](manager/patch-version.md) | 앱 버전 변경 |
| [POST /api/manager/v1/admin-account](manager/post-admin-account.md) | 관리자 계정 등록 (superadmin) |
| [POST /api/manager/v1/auth/login](manager/post-auth-login.md) | IdP authorization code(PKCE)로 매니저 로그인 |
| [POST /api/manager/v1/pot/archive-zero-target](manager/post-pot-archive-zero-target.md) | 정산 대상이 0명인데 남아 있는 팟 일괄 해산 |
| [POST /api/manager/v1/route/stop](manager/post-route-stop.md) | 정류장 생성 |
| [POST /api/manager/v1/route](manager/post-route.md) | 왕복 노선 2개 생성 |

## 보기

GitHub 또는 Mermaid 미리보기를 지원하는 편집기에서 바로 렌더링됩니다.

## PR 규칙

API, 스케줄러, WS 이벤트의 동작을 바꾸는 PR 은 해당 다이어그램도 함께 고칩니다.

## 파일 위치

- API 하나당 파일 하나: `<section>/<method>-<path-slug>.md` (경로 파라미터는 `id` 등으로 표기)
- 관리자 API 는 `manager/`, 여러 API 에 걸친 흐름은 `flow/`

## 작성 규칙

- 각 파일: H1, `PGB-N · 설명` 한 줄, `sequenceDiagram` + `autonumber` 블록 하나
- 참여자 순서: Client, Guard, Pipe, Controller, Service, Repository, PostgreSQL, 외부 시스템. 실제 클래스 이름을 씁니다.
- 가드는 한 단계 + `ref:` 노트, 검증 실패는 컨트롤러 앞의 `alt`
- 에러 메시지는 코드 그대로, 트랜잭션은 `rect` 와 첫 줄 노트, 커밋 뒤 작업은 `-)`
- `;` `#` `<` `>` 는 `#59;` `#35;` `#lt;` `#gt;`
