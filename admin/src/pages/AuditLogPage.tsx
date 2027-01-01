import { type FormEvent } from "react";
import { useSearchParams } from "react-router-dom";
import { UserPagination } from "../components/UserPagination";
import { ROLE_SUPERADMIN, useCurrentManager } from "../lib/current-manager";
import { formatDateTime } from "../lib/format";
import { useFetch } from "../lib/use-fetch";

const ACTION_LABEL = {
  login: "로그인",
  admin_create: "관리자 추가",
  admin_delete: "관리자 삭제",
  admin_role_update: "관리자 권한 변경",
  route_create: "노선 추가",
  route_update: "노선 수정",
  route_deleted_update: "노선 삭제 상태 변경",
  stop_create: "정류장 추가",
  stop_update: "정류장 수정",
  app_version_update: "앱 버전 수정",
  fofo_message_update: "포포 메시지 수정",
  pot_archive_zero_target: "일회성 팟 일괄 해산",
};

const TARGET_LABEL = {
  admin_account: "관리자 계정",
  route: "노선",
  stop: "정류장",
  app_version: "앱 버전",
  fofo_message: "포포 메시지",
  pot: "팟",
};

type AuditLogItem = {
  pk: string;
  admin_email: string;
  action: keyof typeof ACTION_LABEL;
  target_type: keyof typeof TARGET_LABEL | null;
  target_id: string | null;
  before: unknown;
  after: unknown;
  result: "success" | "failure";
  ip: string | null;
  created_at: string;
};

type AuditLogList = {
  items: AuditLogItem[];
  total: number;
  page: number;
  size: number;
};

export function AuditLogPage() {
  const [params] = useSearchParams();
  const { role } = useCurrentManager();
  if (role !== ROLE_SUPERADMIN) {
    return (
      <div className="card" role="alert">
        <h2 className="user-section-title">권한 없음</h2>
        <p>감사 로그는 최고 관리자만 볼 수 있습니다.</p>
      </div>
    );
  }
  return <AuditLogListContent key={params.toString()} />;
}

function AuditLogListContent() {
  const [params, setParams] = useSearchParams();
  const rawPage = Number(params.get("page") ?? 0);
  const page =
    Number.isSafeInteger(rawPage) &&
    rawPage >= 0 &&
    rawPage <= Math.floor(Number.MAX_SAFE_INTEGER / 100)
      ? rawPage
      : 0;
  const filters = new URLSearchParams();
  for (const key of ["action", "target_type", "admin_email", "target_id"]) {
    const value = params.get(key);
    if (value) filters.set(key, value);
  }
  const query = new URLSearchParams(filters);
  query.set("page", String(page));
  query.set("size", "10");
  const list = useFetch<AuditLogList>(
    `/api/manager/v1/audit-log?${query}`,
    "감사 로그를 불러오지 못했습니다.",
  );

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const next = new URLSearchParams();
    for (const [key, value] of new FormData(event.currentTarget)) {
      const filter = String(value).trim();
      if (filter) next.set(key, filter);
    }
    if (next.toString() === params.toString()) list.reload();
    else setParams(next);
  }

  function changePage(next: number) {
    const updated = new URLSearchParams(filters);
    updated.set("page", String(next));
    setParams(updated);
  }

  return (
    <>
      <div className="page-header">
        <h2>감사 로그</h2>
        <button className="button secondary small" onClick={list.reload}>
          새로고침
        </button>
      </div>
      <form className="inline-form user-search" onSubmit={submit}>
        <label>
          작업
          <select name="action" defaultValue={filters.get("action") ?? ""}>
            <option value="">전체</option>
            {Object.entries(ACTION_LABEL).map(([value, label]) => (
              <option key={value} value={value}>
                {label}
              </option>
            ))}
          </select>
        </label>
        <label>
          대상 유형
          <select
            name="target_type"
            defaultValue={filters.get("target_type") ?? ""}
          >
            <option value="">전체</option>
            {Object.entries(TARGET_LABEL).map(([value, label]) => (
              <option key={value} value={value}>
                {label}
              </option>
            ))}
          </select>
        </label>
        <label>
          관리자 이메일 (정확히 일치)
          <input
            name="admin_email"
            defaultValue={filters.get("admin_email") ?? ""}
            maxLength={64}
          />
        </label>
        <label>
          대상 ID
          <input
            name="target_id"
            defaultValue={filters.get("target_id") ?? ""}
            maxLength={64}
          />
        </label>
        <button className="button small" type="submit">
          검색
        </button>
      </form>
      <div className="card" aria-busy={!list.data && !list.error}>
        {list.error ? (
          <div role="alert">
            <p className="error-text">{list.error}</p>
            <button className="button secondary small" onClick={list.reload}>
              다시 시도
            </button>
          </div>
        ) : !list.data ? (
          <p className="placeholder" role="status">
            불러오는 중...
          </p>
        ) : (
          <>
            <div className="user-table-scroll">
              <table>
                <thead>
                  <tr>
                    <th>시간</th>
                    <th>관리자 이메일</th>
                    <th>작업</th>
                    <th>대상</th>
                    <th>결과</th>
                    <th>IP</th>
                    <th>변경 내용</th>
                  </tr>
                </thead>
                <tbody>
                  {list.data.items.map((item) => (
                    <tr key={item.pk}>
                      <td>{formatDateTime(item.created_at)}</td>
                      <td>{item.admin_email}</td>
                      <td>{ACTION_LABEL[item.action] ?? item.action}</td>
                      <td>
                        {item.target_type
                          ? (TARGET_LABEL[item.target_type] ?? item.target_type)
                          : "-"}
                        {item.target_id !== null && (
                          <div className="user-identifier">
                            {item.target_id}
                          </div>
                        )}
                      </td>
                      <td>{item.result === "success" ? "성공" : "실패"}</td>
                      <td>{item.ip ?? "-"}</td>
                      <td>
                        {item.before == null && item.after == null ? (
                          "-"
                        ) : (
                          <details className="audit-log-change">
                            <summary>보기</summary>
                            <div>변경 전</div>
                            <pre>{JSON.stringify(item.before, null, 2)}</pre>
                            <div>변경 후</div>
                            <pre>{JSON.stringify(item.after, null, 2)}</pre>
                          </details>
                        )}
                      </td>
                    </tr>
                  ))}
                  {!list.data.items.length && (
                    <tr>
                      <td colSpan={7} className="placeholder">
                        조건에 맞는 감사 로그가 없습니다.
                      </td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>
            <UserPagination
              page={list.data.page}
              size={list.data.size}
              total={list.data.total}
              onChange={changePage}
            />
          </>
        )}
      </div>
    </>
  );
}
