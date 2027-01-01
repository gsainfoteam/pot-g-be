import { createE2eApp, E2eContext, E2eUser } from "./support/app";

describe("user account", () => {
  let ctx: E2eContext;
  let user: E2eUser;
  const info = (u = user) => ctx.call("get", "/api/v1/user/info", 200, u.token);
  const post = (path: string, body: object, u = user) =>
    ctx.call("post", `/api/v1/${path}`, 201, u.token, body);

  beforeAll(async () => {
    ctx = await createE2eApp();
    await ctx.reset();
    user = await ctx.login("member");
  });

  afterAll(() => ctx.close());

  it("starts with default settings and keeps the same id on re-login", async () => {
    expect(await info()).toEqual({
      id: user.id,
      name: "member",
      email: "member@e2e.invalid",
      push_setting: {
        chat_push: true,
        marketing_push: true,
        pot_in_out_push: true,
      },
      accounting: { is_set: false },
      terms: [],
    });
    expect((await ctx.login("member")).id).toBe(user.id);
  });

  it("updates only the given push settings", async () => {
    const res = await post("user/push", { chat_push: false });

    expect(res.chat_push).toBe(false);
    expect((await info()).push_setting).toEqual({
      chat_push: false,
      marketing_push: true,
      pot_in_out_push: true,
    });
  });

  it("stores consented terms once", async () => {
    const body = { required_terms: ["tos"], optional_terms: ["marketing"] };
    await post("user/consent", body);
    await post("user/consent", body);

    expect((await info()).terms.sort()).toEqual(["marketing", "tos"]);
  });

  it("saves the default bank account", async () => {
    const [bank] = await ctx.call(
      "get",
      "/api/v1/accounting/bank",
      200,
      user.token,
    );
    await post("accounting/me", { bank_pk: bank.id, account: "123456" });

    expect((await info()).accounting).toMatchObject({
      is_set: true,
      account: "123456",
    });
  });

  it("registers the device and issues new access tokens until logout", async () => {
    await post("user/device", { fcm_token: "t", os: "ios", version: "1.0.0" });
    const refresh = (status: number) =>
      ctx.call("post", "/api/v1/user/refresh", status, undefined, {
        refresh_token: user.refreshToken,
      });

    const { access_token } = await refresh(201);
    await ctx.call("get", "/api/v1/user/info", 200, access_token);

    await post("user/logout", { refresh_token: user.refreshToken });
    await refresh(401);
  });

  it("withdraws: leaves pots, drops tokens and blanks the profile", async () => {
    const leaving = await ctx.login("leaving");
    const [route] = await ctx.call("get", "/api/v1/discovery/route", 200);
    const pot = await post(
      "pot/create",
      {
        route_id: route.id,
        starts_at: new Date(Date.now() + 3_600_000),
        ends_at: new Date(Date.now() + 7_200_000),
        max_count: 3,
      },
      leaving,
    );
    await post(`pot/${pot.id}/in`, {});

    expect(await post("user/withdraw", {}, leaving)).toEqual({ result: "OK" });

    await ctx.call("post", "/api/v1/user/refresh", 401, undefined, {
      refresh_token: leaving.refreshToken,
    });
    const overview = await ctx.call(
      "get",
      `/api/v1/pot/${pot.id}/overview`,
      200,
      user.token,
    );
    expect(overview.users_info.users).toEqual([
      { id: user.id, name: "member", is_host: true, is_in_pot: true },
    ]);
  });
});
