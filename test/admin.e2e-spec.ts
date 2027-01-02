import {
  createE2eApp,
  E2eContext,
  E2eUser,
  travelTo,
  waitFor,
} from "./support/app";
import { eq, inArray } from "drizzle-orm";
import { AdminAccountRole } from "@src/admin-database/entity/admin-account.entity";
import { adminChatViewLog } from "@drizzle-schema/admin-chat-view-log";
import { appVersion } from "@drizzle-schema/app-version";
import { fofoChatMsg } from "@drizzle-schema/fofo-chat-msg";
import { route } from "@drizzle-schema/route";
import { stops } from "@drizzle-schema/stops";

const HOUR = 60 * 60_000;
const UNKNOWN = "00000000-0000-4000-8000-000000000000";
const BASE = "/api/manager/v1";

describe("manager API", () => {
  let ctx: E2eContext;
  let superToken: string;
  let admin: string;
  let host: E2eUser;
  let guest: E2eUser;
  let potPk: string;
  // 기준 데이터를 바꾸는 테스트가 있어 원래 값을 보관했다가 되돌림
  let versions: (typeof appVersion.$inferSelect)[];
  let messages: (typeof fofoChatMsg.$inferSelect)[];
  const createdRoutes: string[] = [];
  const createdStops: string[] = [];

  const get = (path: string, status = 200, token = admin) =>
    ctx.call("get", `${BASE}/${path}`, status, token);
  const patch = (path: string, body: object, status = 200) =>
    ctx.call("patch", `${BASE}/${path}`, status, admin, body);
  const post = (path: string, body: object, status = 201, token = admin) =>
    ctx.call("post", `${BASE}/${path}`, status, token, body);

  beforeAll(async () => {
    ctx = await createE2eApp();
    await ctx.reset();
    versions = await ctx.db.select().from(appVersion);
    messages = await ctx.db.select().from(fofoChatMsg);
    superToken = await ctx.manager("super@gm.gist.ac.kr", "superadmin");
    admin = await ctx.manager("admin@gm.gist.ac.kr");
    host = await ctx.login("host");
    guest = await ctx.login("guest");
    const [first] = await ctx.call("get", "/api/v1/discovery/route", 200);
    potPk = (
      await ctx.call("post", "/api/v1/pot/create", 201, host.token, {
        route_id: first.id,
        starts_at: new Date(Date.now() + HOUR),
        ends_at: new Date(Date.now() + 3 * HOUR),
        max_count: 3,
      })
    ).id;
    await ctx.call("post", `/api/v1/pot/${potPk}/in`, 201, guest.token, {});
    await waitFor(
      () => get("fofo-message-status/reservations"),
      (res) => res.total > 0,
    );
  });

  afterAll(async () => {
    jest.useRealTimers();
    await ctx.db.delete(route).where(inArray(route.pk, createdRoutes));
    await ctx.db.delete(stops).where(inArray(stops.pk, createdStops));
    await ctx.db.delete(appVersion);
    await ctx.db.insert(appVersion).values(versions);
    for (const message of messages) {
      await ctx.db
        .update(fofoChatMsg)
        .set(message)
        .where(eq(fofoChatMsg.type, message.type));
    }
    await ctx.close();
  });

  it("manages admin accounts as superadmin only", async () => {
    const body = { email: "New@gm.gist.ac.kr" };

    await post("admin-account", body, 403);
    const created = await post("admin-account", body, 201, superToken);
    expect(created).toMatchObject({
      email: "new@gm.gist.ac.kr",
      role: AdminAccountRole.admin,
    });
    await post("admin-account", body, 409, superToken);
    await post("admin-account", { email: "a@gmail.com" }, 400, superToken);

    const accounts = await get("admin-account");
    const self = accounts.find((a: any) => a.email === "super@gm.gist.ac.kr");
    const account = (pk: string) => `${BASE}/admin-account/${pk}`;
    await ctx.call("delete", account(self.pk), 403, superToken);
    await ctx.call("patch", account(self.pk), 403, superToken, {
      role: AdminAccountRole.admin,
    });
    await ctx.call("delete", account(UNKNOWN), 404, superToken);
    await ctx.call("patch", account(created.pk), 200, superToken, {
      role: AdminAccountRole.superadmin,
    });
    await ctx.call("delete", account(created.pk), 403, superToken);
    await ctx.call("patch", account(created.pk), 200, superToken, {
      role: AdminAccountRole.admin,
    });
    await ctx.call("delete", account(created.pk), 200, superToken);
    expect(await get("admin-account")).toHaveLength(2);
  });

  it("stops accepting a token once the account is removed", async () => {
    const temp = await ctx.manager("temp@gm.gist.ac.kr");
    const accounts = await get("admin-account");
    const { pk } = accounts.find((a: any) => a.email === "temp@gm.gist.ac.kr");

    await ctx.call("delete", `${BASE}/admin-account/${pk}`, 200, superToken);

    await get("auth/me", 401, temp);
    expect(
      await get(
        "audit-log?action=login&admin_email=temp%40gm.gist.ac.kr",
        200,
        superToken,
      ),
    ).toMatchObject({
      total: 1,
      items: [{ admin_email: "temp@gm.gist.ac.kr", result: "success" }],
    });
  });

  it("limits audit log queries to superadmins and records verified login attempts", async () => {
    await get("audit-log", 403);
    await ctx.call("post", `${BASE}/auth/login`, 403, undefined, {
      code: "code:unregistered@gm.gist.ac.kr",
      redirect_uri: "x",
      code_verifier: "x",
    });
    const logins = await get("audit-log?action=login", 200, superToken);
    expect(logins.items).toEqual(
      expect.arrayContaining([
        expect.objectContaining({
          admin_email: "super@gm.gist.ac.kr",
          result: "success",
          target_type: null,
          target_id: null,
          before: null,
          after: null,
          ip: expect.any(String),
          created_at: expect.any(String),
        }),
        expect.objectContaining({
          admin_email: "unregistered@gm.gist.ac.kr",
          result: "failure",
          target_type: null,
          target_id: null,
          before: null,
          after: null,
          ip: expect.any(String),
          created_at: expect.any(String),
        }),
      ]),
    );
    await get("audit-log?action=unknown", 400, superToken);
    await get("audit-log?size=101", 400, superToken);
  });

  it("creates and edits stops and routes, and hides deleted routes", async () => {
    const newStop = (name: string) =>
      post("route/stop", {
        name_kor: name,
        name_eng: name,
        lat: 35.2,
        lng: 126.8,
      });
    const from = await newStop("e2e-from");
    const to = await newStop("e2e-to");
    createdStops.push(from.pk, to.pk);
    const names = {
      short_name_kor: "go",
      short_name_eng: "go",
      reverse_short_name_kor: "back",
      reverse_short_name_eng: "back",
    };
    await post(
      "route",
      { from_stop_pk: from.pk, to_stop_pk: from.pk, ...names },
      400,
    );
    await post(
      "route",
      { from_stop_pk: UNKNOWN, to_stop_pk: to.pk, ...names },
      400,
    );
    const [forward, backward] = await post("route", {
      from_stop_pk: from.pk,
      to_stop_pk: to.pk,
      ...names,
    });
    createdRoutes.push(forward.pk, backward.pk);
    const publicIds = async () =>
      (await ctx.call("get", "/api/v1/discovery/route", 200)).map(
        (r: any) => r.id,
      );
    expect(await publicIds()).toEqual(
      expect.arrayContaining([forward.pk, backward.pk]),
    );

    expect(
      await patch(`route/${forward.pk}`, {
        short_name_kor: "new",
        short_name_eng: "new",
      }),
    ).toMatchObject({ short_name_kor: "new" });
    expect(
      await patch(`route/${forward.pk}/delay-check`, {
        delay_check_enabled: true,
      }),
    ).toMatchObject({ delay_check_enabled: true });
    await patch(`route/${forward.pk}/deleted`, { is_deleted: true });
    // 역방향 노선 ID 로도 생성 기록을 찾을 수 있음
    expect(
      await get(
        `audit-log?action=route_create&target_id=${createdRoutes.at(-1)}`,
        200,
        superToken,
      ),
    ).toMatchObject({ total: 1 });
    const filter = `audit-log?action=route_update&admin_email=admin%40gm.gist.ac.kr&target_type=route&target_id=${forward.pk}&size=1`;
    expect(await get(filter, 200, superToken)).toMatchObject({
      items: [
        {
          admin_email: "admin@gm.gist.ac.kr",
          action: "route_update",
          target_type: "route",
          target_id: forward.pk,
          result: "success",
          before: { delayCheckEnabled: false },
          after: { delayCheckEnabled: true },
        },
      ],
      total: 2,
      page: 0,
      size: 1,
    });
    const namesPage = await get(`${filter}&page=1`, 200, superToken);
    expect(namesPage.items[0].before).toEqual({
      shortNameKor: "go",
      shortNameEng: "go",
    });
    expect(namesPage.items[0].after).toEqual({
      shortNameKor: "new",
      shortNameEng: "new",
    });
    expect(await publicIds()).not.toContain(forward.pk);
    expect(
      await patch(`route/stop/${from.pk}`, {
        name_kor: "renamed",
        name_eng: "renamed",
      }),
    ).toMatchObject({ name_kor: "renamed", lat: 35.2 });
    await patch(`route/${UNKNOWN}`, names, 400);
    expect((await get("route/stop")).map((s: any) => s.pk)).toContain(to.pk);
    expect((await get("route")).map((r: any) => r.pk)).toContain(backward.pk);
  });

  it("updates the app version seen by the app", async () => {
    await patch("version", { ios_min_version: "abc" }, 400);
    await patch("version", { ios_min_version: "9.9.9" });

    const seen = await ctx.call("get", "/api/v1/version", 200);
    expect(seen.ios_min_version).toBe("9.9.9");
    expect(await get("version")).toEqual(seen);
  });

  it("edits fofo messages and validates placeholders and timing", async () => {
    const list = await get("fofo-messages");
    const delay = "fofo-delay-check-request-v1";
    const edit = (type: string, body: object, status: number) =>
      patch(`fofo-messages/${type}`, body, status);
    const plain = list.find((m: any) => m.timing_anchor === null);

    await edit("unknown", { message: "x", enabled: true }, 404);
    await edit(plain.type, { message: "", enabled: true }, 400);
    await edit(plain.type, { message: "{}{0}", enabled: true }, 400);
    await edit(delay, { message: "x", enabled: true }, 400);
    await edit(delay, { message: "x", enabled: true, offset_minutes: 5 }, 400);
    await edit(plain.type, { message: "edited", enabled: false }, 200);

    const updated = (await get("fofo-messages")).find(
      (m: any) => m.type === plain.type,
    );
    expect(updated).toMatchObject({ message: "edited", enabled: false });
  });

  it("lists pots and shows a pot detail", async () => {
    const list = await get("pot");
    expect(list).toMatchObject({ total: 1, page: 0, size: 10 });
    expect(list.items[0]).toMatchObject({
      pk: potPk,
      status: "BEFORE_CONFIRMED",
      current: 2,
      total: 3,
    });
    expect((await get("pot/active")).total).toBe(1);
    expect((await get("pot?search=no-such-pot")).total).toBe(0);
    await get("pot?size=101", 400);

    const detail = await get(`pot/${potPk}`);
    expect(detail).toMatchObject({
      host_user_pk: host.id,
      joined_user_pks: [host.id, guest.id],
      is_reported: false,
      accounting: null,
      users: { [host.id]: "host", [guest.id]: "guest" },
    });
    await get(`pot/${UNKNOWN}`, 404);
    await get("pot/abc", 400);
  });

  it("shows chat only for reported pots and logs the view", async () => {
    await get(`pot/${potPk}/chat`, 403);
    await ctx.call("post", `/api/v1/pot/${potPk}/report`, 201, host.token, {
      report_target_id: guest.id,
      reason: "abuse",
    });

    const chat = await get(`pot/${potPk}/chat`);

    expect(chat).toMatchObject({ pot_pk: potPk, messages: [] });
    const logs = await ctx.db
      .select()
      .from(adminChatViewLog)
      .where(eq(adminChatViewLog.potRoomFk, potPk));
    expect(logs).toHaveLength(1);
  });

  it("searches users and shows their devices and pots", async () => {
    const found = await get("user?name=gue");
    expect(found).toMatchObject({ total: 1 });
    expect(found.items[0]).toMatchObject({ pk: guest.id, name: "guest" });
    expect((await get("user?status=withdrawn")).total).toBe(0);
    await get("user?status=wrong", 400);

    const detail = await get(`user/${guest.id}`);
    expect(detail.devices).toHaveLength(1);
    const pots = await get(`user/${guest.id}/pots`);
    expect(pots.items.map((p: any) => p.pk)).toEqual([potPk]);
    await get(`user/${UNKNOWN}`, 404);
  });

  it("validates manager input at its limits", async () => {
    for (const path of [
      "pot?page=-1",
      "pot?size=0",
      "user?size=101",
      `pot?search=${"a".repeat(65)}`,
      `user?name=${"a".repeat(33)}`,
      "fofo-message-status/sent?size=101",
      "user/abc",
    ]) {
      await get(path, 400);
    }
    expect((await get("pot?page=9")).items).toEqual([]);
    await post(
      "route/stop",
      { name_kor: "x", name_eng: "x", lat: 91, lng: 0 },
      400,
    );
    await post(
      "route/stop",
      { name_kor: "", name_eng: "x", lat: 0, lng: 0 },
      400,
    );
    await patch("route/abc", {}, 400);
    await post(
      "admin-account",
      { email: "r@gm.gist.ac.kr", role: 7 },
      400,
      superToken,
    );
  });

  it("keeps the other versions on a partial version update", async () => {
    const before = await get("version");

    const after = await patch("version", { aos_latest_version: "8.8.8" });

    expect(after).toEqual({ ...before, aos_latest_version: "8.8.8" });
  });

  it("reports the dashboard numbers", async () => {
    const status = await get("dashboard/status");
    expect(status).toMatchObject({
      websocket: { totalConnections: 0, canDeploySafely: true },
      users: { totalActiveUsers: 2 },
      activePots: { waitingDeparture: 1 },
      recentReportCount: 1,
    });
    expect(await get("dashboard/websocket-status")).toEqual(status.websocket);

    const stats = await get("dashboard/stats");
    expect(stats.summary).toMatchObject({
      totalCreatedPots: 1,
      confirmedPots: 0,
      matchingRate: 0,
    });
    expect(stats.potsByHour).toHaveLength(24);
    const past = await get("dashboard/stats?from=2000-01-01&to=2000-01-02");
    expect(past.summary.totalCreatedPots).toBe(0);
  });

  it("lists reservations and sent fofo messages, then cleans up finished pots", async () => {
    const reservations = await get("fofo-message-status/reservations");
    expect(reservations.items[0]).toMatchObject({
      pot_pk: potPk,
      status: "scheduled",
    });

    await ctx.call(
      "post",
      `/api/v1/pot/${potPk}/departure/confirm`,
      201,
      host.token,
      { departure_time: new Date(Date.now() + 2 * HOUR) },
    );
    await waitFor(
      () => get("fofo-message-status/sent"),
      (res) => res.total > 0,
    );
    await waitFor(
      () => get("fofo-message-status/reservations"),
      (res) => res.total === 2,
    );

    travelTo(new Date(Date.now() + 2 * 24 * HOUR));
    // 토큰(유저 6시간, 매니저 1일)이 만료됐으므로 다시 로그인
    admin = await ctx.manager("later@gm.gist.ac.kr");
    host = await ctx.login("host");
    guest = await ctx.login("guest");
    expect((await get("pot/overdue")).map((p: any) => p.pk)).toEqual([potPk]);
    expect(await post("pot/archive-zero-target", {})).toEqual({
      archived_count: 0,
      archived_pot_pks: [],
    });

    const banks = await ctx.call(
      "get",
      "/api/v1/accounting/bank",
      200,
      host.token,
    );
    await ctx.call(
      "post",
      `/api/v1/accounting/pot/${potPk}/request`,
      201,
      host.token,
      {
        total_cost: 10000,
        cost_per_user: 5000,
        requested_user: [guest.id],
        account_info: {
          use_exist_info: false,
          bank_pk: banks[0].id,
          account: "123456",
        },
      },
    );
    await ctx.call(
      "post",
      `/api/v1/accounting/pot/${potPk}/confirm`,
      201,
      host.token,
      { accounting_results: [{ user_pk: guest.id, accounting_done: true }] },
    );

    expect(await post("pot/archive-zero-target", {})).toEqual({
      archived_count: 1,
      archived_pot_pks: [potPk],
    });
    expect((await get("pot/active")).total).toBe(0);
    expect(await post("pot/archive-zero-target", {})).toMatchObject({
      archived_count: 0,
    });
  });
});
