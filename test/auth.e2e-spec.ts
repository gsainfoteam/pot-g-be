import { createE2eApp, E2eContext, E2eUser } from "./support/app";
import { AdminAccountRole } from "@src/admin-database/entity/admin-account.entity";

const ID = "00000000-0000-4000-8000-000000000000";

describe("authentication and input validation", () => {
  let ctx: E2eContext;
  let user: E2eUser;
  let admin: string;

  beforeAll(async () => {
    ctx = await createE2eApp();
    await ctx.reset();
    user = await ctx.login("auth");
    admin = await ctx.manager("admin@gm.gist.ac.kr");
  });

  afterAll(() => ctx.close());

  it.each([
    ["get", "/api/v1/user/info"],
    ["post", "/api/v1/user/device"],
    ["post", "/api/v1/user/push"],
    ["post", "/api/v1/user/consent"],
    ["post", "/api/v1/user/logout"],
    ["post", "/api/v1/user/withdraw"],
    ["get", "/api/v1/pot/me"],
    ["post", "/api/v1/pot/create"],
    ["get", `/api/v1/pot/${ID}/info`],
    ["get", `/api/v1/pot/${ID}/overview`],
    ["get", `/api/v1/pot/${ID}/events`],
    ["post", `/api/v1/pot/${ID}/in`],
    ["post", `/api/v1/pot/${ID}/out`],
    ["post", `/api/v1/pot/${ID}/kick`],
    ["post", `/api/v1/pot/${ID}/report`],
    ["post", `/api/v1/pot/${ID}/departure/confirm`],
    ["get", "/api/v1/accounting/bank"],
    ["post", "/api/v1/accounting/me"],
    ["post", `/api/v1/accounting/pot/${ID}/request`],
    ["post", `/api/v1/accounting/pot/${ID}/confirm`],
  ] as const)("requires a user token: %s %s", async (method, path) => {
    await ctx.call(method, path, 401);
    await ctx.call(method, path, 401, "not-a-jwt");
  });

  it.each([
    ["get", "/api/manager/v1/auth/me"],
    ["get", "/api/manager/v1/admin-account"],
    ["get", "/api/manager/v1/dashboard/status"],
    ["get", "/api/manager/v1/dashboard/stats"],
    ["get", "/api/manager/v1/fofo-messages"],
    ["get", "/api/manager/v1/fofo-message-status/sent"],
    ["get", "/api/manager/v1/pot"],
    ["get", "/api/manager/v1/route"],
    ["get", "/api/manager/v1/user"],
    ["patch", "/api/manager/v1/version"],
  ] as const)(
    "rejects anonymous and user tokens on the manager API: %s %s",
    async (method, path) => {
      await ctx.call(method, path, 401);
      await ctx.call(method, path, 401, user.token);
    },
  );

  it("rejects a bad IdP token and a bad refresh token", async () => {
    await ctx.call("post", "/api/v1/user/login", 401, undefined, {
      token: "garbage",
      device_id: "d",
    });
    await ctx.call("post", "/api/v1/user/refresh", 401, undefined, {
      refresh_token: "garbage",
    });
  });

  it("allows manager login only for registered gist accounts", async () => {
    const login = (email: string, status: number) =>
      ctx.call("post", "/api/manager/v1/auth/login", status, undefined, {
        code: `code:${email}`,
        redirect_uri: "x",
        code_verifier: "x",
      });

    await login("stranger@gm.gist.ac.kr", 403);
    await ctx.call("post", "/api/manager/v1/auth/login", 400, undefined, {});
    await expect(
      ctx.call("get", "/api/manager/v1/auth/me", 200, admin),
    ).resolves.toEqual({
      email: "admin@gm.gist.ac.kr",
      role: AdminAccountRole.admin,
    });
  });

  it("validates search, event list and logout input", async () => {
    await ctx.call("get", "/api/v1/discovery/list?limit=101", 400);
    await ctx.call("get", "/api/v1/discovery/list?limit=0", 400);
    await ctx.call("get", "/api/v1/discovery/list?route_id=abc", 400);
    await ctx.call("get", "/api/v1/discovery/list?starts_at=abc", 400);
    await ctx.call("get", `/api/v1/pot/${ID}/events?limit=51`, 400, user.token);
    await ctx.call("post", "/api/v1/user/logout", 400, user.token, {});
  });

  it("serves the public reference data without a token", async () => {
    const stops = await ctx.call("get", "/api/v1/discovery/stop", 200);
    const routes = await ctx.call("get", "/api/v1/discovery/route", 200);
    const version = await ctx.call("get", "/api/v1/version", 200);

    expect(stops.length).toBeGreaterThan(0);
    expect(routes.length).toBeGreaterThan(0);
    expect(Object.keys(version).sort()).toEqual([
      "aos_latest_version",
      "aos_min_version",
      "ios_latest_version",
      "ios_min_version",
    ]);
  });
});
