import { createE2eApp, E2eContext, E2eUser, travelTo } from "./support/app";
import {
  createPot,
  HOUR,
  potBody,
  readTogether,
  UNKNOWN,
} from "./support/fixtures";
import { PotEventRepository } from "@src/database/repository/pot-event.repository";
import { UserRepository } from "@src/database/repository/user.repository";
import { eq } from "drizzle-orm";
import { userPotRoom } from "@drizzle-schema/user-pot-room";
import { users } from "@drizzle-schema/users";

describe("edge cases: tokens, boundaries, bad input and races", () => {
  let ctx: E2eContext;
  let routeId: string;
  let a: E2eUser;
  let b: E2eUser;

  const raw = (token: string, path: string) =>
    ctx.http().get(path).auth(token, { type: "bearer" });
  const members = async (potPk: string) =>
    (
      await ctx.db
        .select()
        .from(userPotRoom)
        .where(eq(userPotRoom.potRoomFk, potPk))
    ).length;

  beforeAll(async () => {
    ctx = await createE2eApp();
    await ctx.reset();
    a = await ctx.login("a");
    b = await ctx.login("b");
    routeId = (await ctx.call("get", "/api/v1/discovery/route", 200))[0].id;
  });

  afterEach(() => {
    jest.useRealTimers();
    jest.restoreAllMocks();
  });

  afterAll(() => ctx.close());

  it("rejects tampered and unsigned tokens", async () => {
    const [header, , signature] = a.token.split(".");
    const payload = Buffer.from(
      JSON.stringify({ userId: b.id, devicePk: UNKNOWN }),
    ).toString("base64url");
    const none = Buffer.from('{"alg":"none","typ":"JWT"}').toString(
      "base64url",
    );

    for (const token of [
      `${header}.${payload}.${signature}`,
      `${none}.${payload}.`,
    ]) {
      await raw(token, "/api/v1/user/info").expect(401);
    }
  });

  it("expires access tokens after 6 hours and refresh tokens after 30 days", async () => {
    const user = await ctx.login("expiring");
    const refresh = (status: number) =>
      ctx.call("post", "/api/v1/user/refresh", status, undefined, {
        refresh_token: user.refreshToken,
      });

    travelTo(new Date(Date.now() + 7 * HOUR));
    await raw(user.token, "/api/v1/user/info").expect(401);
    const { access_token } = await refresh(201);
    await raw(access_token, "/api/v1/user/info").expect(200);

    travelTo(new Date(Date.now() + 31 * 24 * HOUR));
    await refresh(401);
  });

  it("accepts the limits of capacity and departure window", async () => {
    const start = Date.now() + HOUR;
    for (const overrides of [
      { max_count: 2 },
      { max_count: 4 },
      {
        starts_at: new Date(start),
        ends_at: new Date(start + 24 * HOUR),
      },
    ]) {
      const res = await ctx.call(
        "post",
        "/api/v1/pot/create",
        201,
        a.token,
        potBody(routeId, overrides),
      );
      expect(res.result).toBe("OK");
    }
  });

  it("returns empty results past the last page and for limit 0", async () => {
    const id = await createPot(ctx, a);
    const page = await ctx.call("get", "/api/v1/discovery/list?offset=99", 200);
    expect(page.list).toEqual([]);
    expect(page.total).toBeGreaterThan(0);
    await ctx.call("get", "/api/v1/discovery/list?offset=-1", 400);

    const events = (query: string) =>
      ctx.call("get", `/api/v1/pot/${id}/events?${query}`, 200, a.token);
    expect((await events("limit=0")).events).toEqual([]);
    const [first] = (await events("limit=50")).events;
    expect((await events(`starts_from=1`)).events).toEqual([]);
    expect((await events("limit=50&except=999999999")).events[0].id).toBe(
      first.id,
    );
  });

  it("confirms the departure only once when requested concurrently", async () => {
    const id = await createPot(ctx, a, [b]);
    const body = { departure_time: new Date(Date.now() + 2 * HOUR) };
    readTogether(ctx.app.get(PotEventRepository), "findByIdWithoutChat", 3);

    const results = await Promise.all(
      [1, 2, 3].map(() =>
        ctx.call(
          "post",
          `/api/v1/pot/${id}/departure/confirm`,
          201,
          a.token,
          body,
        ),
      ),
    );

    expect(results.filter((r) => r.result === "OK")).toHaveLength(1);
  });

  it("admits only as many concurrent joins as the capacity allows", async () => {
    const guests = await Promise.all(
      ["g1", "g2", "g3", "g4"].map((name) => ctx.login(name)),
    );
    const id = await createPot(ctx, a, [], { max_count: 2 });

    readTogether(ctx.app.get(PotEventRepository), "findByIdWithoutChat", 4);

    const results = await Promise.all(
      guests.map((g) =>
        ctx.call("post", `/api/v1/pot/${id}/in`, 201, g.token, {}),
      ),
    );

    expect(results.map((r) => r.result).sort()).toEqual([
      "OK",
      "PotFull",
      "PotFull",
      "PotFull",
    ]);
    expect(await members(id)).toBe(2);
  });

  // 아래는 알려진 버그를 지금 동작 그대로 고정. 고치면 실패하므로 그때 바꿈
  it("known bug: creates duplicate users on concurrent first logins", async () => {
    const login = () =>
      ctx.call("post", "/api/v1/user/login", 201, undefined, {
        token: "fake-idp:twin",
        device_id: "d",
      });

    readTogether(ctx.app.get(UserRepository), "findUserByIdpSub", 3);

    await Promise.all([login(), login(), login()]);

    const rows = await ctx.db
      .select()
      .from(users)
      .where(eq(users.idpSub, "twin"));
    expect(rows).toHaveLength(3);
  });

  it("known bug: lets a withdrawn user keep creating pots", async () => {
    const gone = await ctx.login("gone");
    await ctx.call("post", "/api/v1/user/withdraw", 201, gone.token, {});

    await raw(gone.token, "/api/v1/user/info").expect(401);
    const res = await ctx.call(
      "post",
      "/api/v1/pot/create",
      201,
      gone.token,
      potBody(routeId),
    );

    expect(res.result).toBe("OK");
  });

  it("known bug: accepts a manager token on the user API", async () => {
    const admin = await ctx.manager("edge@gm.gist.ac.kr");

    await raw(admin, "/api/v1/pot/me").expect(200);
  });

  it("accepted: logs out whoever owns the given refresh token", async () => {
    const victim = await ctx.login("victim");

    await ctx.call("post", "/api/v1/user/logout", 201, a.token, {
      refresh_token: victim.refreshToken,
    });

    await ctx.call("post", "/api/v1/user/refresh", 401, undefined, {
      refresh_token: victim.refreshToken,
    });
  });

  it.each([
    ["a fractional max_count", { max_count: 2.5 }],
    ["a missing max_count", { max_count: undefined }],
    ["an unparsable date", { starts_at: "abc" }],
  ])("known bug: answers 500 to %s", async (_, overrides) => {
    await ctx.call(
      "post",
      "/api/v1/pot/create",
      500,
      a.token,
      potBody(routeId, overrides),
    );
  });

  it("known bug: answers 500 to a malformed pot id or login body", async () => {
    await raw(a.token, "/api/v1/pot/abc/info").expect(500);
    await raw(a.token, "/api/v1/pot/abc/events").expect(500);
    await ctx.call("post", "/api/v1/pot/abc/in", 500, a.token, {});
    await ctx.call("post", "/api/v1/user/login", 500, undefined, {
      token: "fake-idp:nodevice",
    });
  });
});
