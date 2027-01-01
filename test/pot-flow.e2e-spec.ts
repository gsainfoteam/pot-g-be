import { and, eq } from "drizzle-orm";
import { fofoChatReservation } from "@drizzle-schema/fofo-chat-reservation";
import { potEvent } from "@drizzle-schema/pot-event";
import { potRoom } from "@drizzle-schema/pot-room";
import { userBank } from "@drizzle-schema/user-bank";
import { userPotRoom } from "@drizzle-schema/user-pot-room";
import {
  createE2eApp,
  E2eContext,
  E2eUser,
  travelTo,
  waitFor,
} from "./support/app";

const HOUR = 60 * 60_000;

describe("pot flow: create, join, leave, confirm departure, accounting", () => {
  let ctx: E2eContext;
  let routeId: string;
  let bankPk: string;
  let a: E2eUser;
  let b: E2eUser;
  let c: E2eUser;
  let d: E2eUser;

  beforeAll(async () => {
    ctx = await createE2eApp();
    await ctx.reset();
    [a, b, c, d] = [
      await ctx.login("a"),
      await ctx.login("b"),
      await ctx.login("c"),
      await ctx.login("d"),
    ];
    routeId = (await ctx.get("/api/v1/discovery/route"))[0].id;
    bankPk = (await ctx.get("/api/v1/accounting/bank", a))[0].id;
  });

  afterEach(() => jest.useRealTimers());

  afterAll(() => ctx.close());

  async function createPot(host: E2eUser) {
    const res = await ctx.post("/api/v1/pot/create", host, {
      route_id: routeId,
      starts_at: new Date(Date.now() + HOUR).toISOString(),
      ends_at: new Date(Date.now() + 3 * HOUR).toISOString(),
      max_count: 3,
    });
    expect(res.result).toBe("OK");
    return res.id as string;
  }

  const members = (potPk: string) =>
    ctx.db.select().from(userPotRoom).where(eq(userPotRoom.potRoomFk, potPk));

  const hostOf = async (potPk: string) =>
    (await members(potPk)).filter((m) => m.isHost).map((m) => m.userFk);

  const reservationTypes = async (potPk: string) =>
    (
      await ctx.db
        .select()
        .from(fofoChatReservation)
        .where(eq(fofoChatReservation.potFk, potPk))
    )
      .map((r) => r.fofoChatMsgType)
      .sort();

  const popoTypes = async (potPk: string) =>
    (
      await ctx.db
        .select()
        .from(potEvent)
        .where(
          and(eq(potEvent.potFk, potPk), eq(potEvent.type, "popo_chat_v1")),
        )
    ).map((e) => (e.data as { popoChatType: string }).popoChatType);

  const request = (requested: E2eUser[], account: string, extra = {}) => ({
    total_cost: 5000 * (requested.length + 1),
    cost_per_user: 5000,
    requested_user: requested.map((u) => u.id),
    account_info: { use_exist_info: false, bank_pk: bankPk, account },
    ...extra,
  });

  it("runs from creation to everyone leaving", async () => {
    const potPk = await createPot(a);
    await waitFor(
      () => reservationTypes(potPk),
      (types) => types.join() === "popo-auto-archive-no-departure-confirm-v1",
    );

    // 참여 · 정원 · 퇴장 · 방장 승계
    expect((await ctx.post(`/api/v1/pot/${potPk}/in`, b)).result).toBe("OK");
    expect((await ctx.post(`/api/v1/pot/${potPk}/in`, c)).result).toBe("OK");
    expect((await ctx.post(`/api/v1/pot/${potPk}/in`, d)).result).toBe(
      "PotFull",
    );
    expect((await ctx.post(`/api/v1/pot/${potPk}/out`, c)).result).toBe("OK");
    expect(await members(potPk)).toHaveLength(2);
    expect((await ctx.post(`/api/v1/pot/${potPk}/in`, c)).result).toBe("OK");
    expect((await ctx.post(`/api/v1/pot/${potPk}/out`, a)).result).toBe("OK");
    expect(await hostOf(potPk)).toEqual([b.id]);

    const info = await ctx.get(`/api/v1/pot/${potPk}/info`, b);
    expect(info.users_info.current).toBe(2);
    expect(
      info.users_info.users.find((u: { is_host: boolean }) => u.is_host).id,
    ).toBe(b.id);
    await ctx.http().get(`/api/v1/pot/${potPk}/info`).expect(401);
    await ctx
      .http()
      .get(`/api/v1/pot/${potPk}/info`)
      .auth(a.token, { type: "bearer" })
      .expect(403);

    // 출발 확정
    const departure = {
      departure_time: new Date(Date.now() + 2 * HOUR).toISOString(),
    };
    const confirmPath = `/api/v1/pot/${potPk}/departure/confirm`;
    expect((await ctx.post(confirmPath, c, departure)).result).toBe("NotAHost");
    expect((await ctx.post(confirmPath, b, departure)).result).toBe("OK");
    expect((await ctx.post(confirmPath, b, departure)).result).toBe(
      "AfterDepartureConfirmed",
    );
    expect((await ctx.post(`/api/v1/pot/${potPk}/in`, d)).result).toBe(
      "AfterDepartureConfirmed",
    );
    expect((await ctx.post(`/api/v1/pot/${potPk}/out`, c)).result).toBe(
      "AfterDepartureConfirmed",
    );
    const [room] = await ctx.db
      .select()
      .from(potRoom)
      .where(eq(potRoom.pk, potPk));
    expect(room.isDepartureConfirmed).toBe(true);
    await waitFor(
      () => reservationTypes(potPk),
      (types) =>
        types.join() ===
        ["popo-accounting-reminder-v1", "popo-reminder-taxi-call-v1"].join(),
    );
    await waitFor(
      () => popoTypes(potPk),
      (types) => types.includes("popo-departure-confirmed-v1"),
    );

    // 정산: 출발 10분 뒤부터
    const requestPath = `/api/v1/accounting/pot/${potPk}/request`;
    expect(
      (await ctx.post(requestPath, b, request([c], "11111111"))).result,
    ).toBe("BeforeDeparture");
    travelTo(new Date(Date.now() + 2 * HOUR + 11 * 60_000));
    expect(
      (await ctx.post(requestPath, b, request([c], "11111111"))).result,
    ).toBe("OK");
    expect(
      (await ctx.post(requestPath, b, request([c], "11111111"))).result,
    ).toBe("AlreadyRequested");

    const done = {
      accounting_results: [{ user_pk: c.id, accounting_done: true }],
    };
    const donePath = `/api/v1/accounting/pot/${potPk}/confirm`;
    expect((await ctx.post(donePath, c, done)).result).toBe(
      "NotAccountingRequester",
    );
    expect((await ctx.post(`/api/v1/pot/${potPk}/out`, c)).result).toBe(
      "NotYetPaymentConfirmed",
    );
    expect((await ctx.post(donePath, b, done)).result).toBe("OK");

    const settled = await ctx.get(`/api/v1/pot/${potPk}/info`, b);
    expect(settled.accounting_info).toMatchObject({
      requesting_user: b.id,
      total_cost: 10000,
      bank_account: "11111111",
      accounting_results: [{ user_pk: c.id, accounting_done: true }],
    });
    await waitFor(
      () => reservationTypes(potPk),
      (types) => types.includes("popo-auto-archive-v1"),
    );

    // 이벤트 조회: 최신 limit 개를 오래된 것부터.
    // 정산 완료 안내는 응답 뒤에 저장되므로 먼저 기다림
    await waitFor(
      () => popoTypes(potPk),
      (types) => types.includes("popo-auto-archive-accounting-fin-v1"),
    );
    const all = (await ctx.get(`/api/v1/pot/${potPk}/events?limit=50`, b))
      .events;
    const last = (await ctx.get(`/api/v1/pot/${potPk}/events?limit=2`, b))
      .events;
    expect(all[0].event_type).toBe("create_v1");
    // 정렬 기준이 timestamp 뿐이라, 시각이 같은 이벤트는 순서를 비교하지 않음
    const times = (events: { timestamp: string }[]) =>
      events.map((e) => e.timestamp);
    expect(times(all.slice(-2))).not.toContain(undefined);
    expect(times(last)).toEqual(times(all.slice(-2)));
    for (const event of last) expect(all).toContainEqual(event);

    expect((await ctx.post(`/api/v1/pot/${potPk}/out`, c)).result).toBe("OK");
    expect((await ctx.post(`/api/v1/pot/${potPk}/out`, b)).result).toBe("OK");
    const mine = await ctx.get("/api/v1/pot/me", b);
    expect(mine.pot_list).toEqual([]);
    expect(await reservationTypes(potPk)).toEqual([]);
  });

  async function departedPot(host: E2eUser, guest: E2eUser) {
    const potPk = await createPot(host);
    expect((await ctx.post(`/api/v1/pot/${potPk}/in`, guest)).result).toBe(
      "OK",
    );
    const confirmed = await ctx.post(
      `/api/v1/pot/${potPk}/departure/confirm`,
      host,
      { departure_time: new Date(Date.now() + 2 * HOUR).toISOString() },
    );
    expect(confirmed.result).toBe("OK");
    // 확정 뒤 비동기 예약이 끝나기 전에 시계를 옮기면 예약이 실패함
    await waitFor(
      () => reservationTypes(potPk),
      (types) =>
        types.join() ===
        "popo-accounting-reminder-v1,popo-reminder-taxi-call-v1",
    );
    travelTo(new Date(Date.now() + 2 * HOUR + 11 * 60_000));
    return potPk;
  }

  it("does not let the payer leave before everyone has paid", async () => {
    const potPk = await departedPot(a, c);
    const requested = await ctx.post(
      `/api/v1/accounting/pot/${potPk}/request`,
      a,
      request([c], "22222222"),
    );
    expect(requested.result).toBe("OK");

    const res = await ctx.post(`/api/v1/pot/${potPk}/out`, a);
    expect(res.result).toBe("NotYetPaymentCompleted");
  });

  // 알려진 버그를 지금 동작 그대로 고정. 고치면 실패하므로 그때 기대값을 바꿈
  it("known bug: fails with 500 when saving over a stored account", async () => {
    await ctx.post("/api/v1/accounting/me", d, {
      bank_pk: bankPk,
      account: "33333333",
    });
    const potPk = await departedPot(d, b);
    const body = request([b], "44444444");
    ctx.slack.sendText.mockClear();

    // 올바른 동작: 201 이고 저장된 계좌가 44444444 로 바뀜
    await ctx
      .http()
      .post(`/api/v1/accounting/pot/${potPk}/request`)
      .auth(d.token, { type: "bearer" })
      .send({
        ...body,
        account_info: { ...body.account_info, need_set: true },
      })
      .expect(500);

    expect(JSON.stringify(ctx.slack.sendText.mock.calls)).toContain(
      "user_bank",
    );
    const rows = await ctx.db
      .select()
      .from(userBank)
      .where(eq(userBank.userFk, d.id));
    expect(rows.map((r) => r.account)).toEqual(["33333333"]);
  });
});
