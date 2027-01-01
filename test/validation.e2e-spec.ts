import { createE2eApp, E2eContext, E2eUser, travelTo } from "./support/app";
import { potBody, UNKNOWN } from "./support/fixtures";

describe("HTTP request validation", () => {
  let ctx: E2eContext;
  let user: E2eUser;
  let routeId: string;
  const accountingRequest = `accounting/pot/${UNKNOWN}/request`;
  const accountingConfirm = `accounting/pot/${UNKNOWN}/confirm`;
  const departureConfirm = `pot/${UNKNOWN}/departure/confirm`;
  const kick = `pot/${UNKNOWN}/kick`;
  const requestBody = {
    total_cost: 5000,
    cost_per_user: 5000,
    account_info: { use_exist_info: true },
    requested_user: [],
  };
  const accountingResult = { user_pk: UNKNOWN, accounting_done: true };

  beforeAll(async () => {
    ctx = await createE2eApp();
    await ctx.reset();
    user = await ctx.login("validation");
    const [route] = await ctx.get("/api/v1/discovery/route");
    routeId = route.id;
  });

  afterEach(() => jest.useRealTimers());
  afterAll(() => ctx.close());

  const post = (path: string, status: number, body: object) =>
    ctx.call("post", `/api/v1/${path}`, status, user.token, body);

  it.each<[string, object]>([
    ["user/login", { token: "fake-idp:missing-device" }],
    ["user/login", { token: 1, device_id: "device" }],
    ["user/refresh", {}],
    ["user/refresh", { refresh_token: 1 }],
    ["user/device", { fcm_token: 1, os: "iOS", version: "1.0.0" }],
    ["user/push", { chat_push: "true" }],
    ["user/consent", { optional_terms: [1] }],
    ["accounting/me", { account: "12345" }],
    ["accounting/me", { bank_pk: UNKNOWN, account: 12345 }],
    [accountingRequest, { ...requestBody, total_cost: undefined }],
    [accountingRequest, { ...requestBody, cost_per_user: "5000" }],
    [accountingRequest, { ...requestBody, account_info: {} }],
    [
      accountingRequest,
      { ...requestBody, account_info: { use_exist_info: "true" } },
    ],
    [accountingRequest, { ...requestBody, account_info: null }],
    [accountingRequest, { ...requestBody, requested_user: ["bad-uuid"] }],
    [accountingConfirm, {}],
    [accountingConfirm, { accounting_results: [null] }],
    [accountingConfirm, { accounting_results: [[accountingResult]] }],
    [accountingConfirm, { accounting_results: [{ user_pk: UNKNOWN }] }],
    [
      accountingConfirm,
      {
        accounting_results: [{ ...accountingResult, accounting_done: "true" }],
      },
    ],
    [departureConfirm, {}],
    [departureConfirm, { departure_time: null }],
    [departureConfirm, { departure_time: 123 }],
    [kick, {}],
    [kick, { user_id: 123 }],
  ])("rejects %s with body %j", async (path, body) => {
    expect(await post(path, 400, body)).toEqual({
      statusCode: 400,
      message: "Bad Request Exception",
    });
  });

  it.each([
    { starts_at: undefined },
    { ends_at: undefined },
    { starts_at: null },
    { ends_at: 123 },
    { max_count: "3" },
    { route_id: "bad-uuid" },
  ])("rejects pot creation with overrides %j", async (overrides) => {
    expect(await post("pot/create", 400, potBody(routeId, overrides))).toEqual({
      statusCode: 400,
      message: "Bad Request Exception",
    });
  });

  it.each<["get" | "post", string, object | undefined]>([
    ["get", "pot/bad-id/events", undefined],
    ["get", "pot/bad-id/info", undefined],
    ["get", "pot/bad-id/overview", undefined],
    ["post", "pot/bad-id/in", undefined],
    ["post", "pot/bad-id/out", undefined],
    [
      "post",
      "pot/bad-id/report",
      { report_target_id: UNKNOWN, reason: "Reason" },
    ],
    [
      "post",
      "pot/bad-id/departure/confirm",
      { departure_time: "2030-01-01T02:00:00Z" },
    ],
    ["post", "pot/bad-id/kick", { user_id: UNKNOWN }],
    ["post", "accounting/pot/bad-id/request", requestBody],
    ["post", "accounting/pot/bad-id/confirm", { accounting_results: [] }],
  ])("rejects malformed potPk on %s %s", async (method, path, body) => {
    expect(
      await ctx.call(method, `/api/v1/${path}`, 400, user.token, body),
    ).toEqual({
      statusCode: 400,
      message: "Validation failed (uuid is expected)",
    });
  });

  it.each(["user/device", "user/push", "user/consent"])(
    "accepts omitted optional fields on %s",
    async (path) => {
      await post(path, 201, {});
    },
  );

  it("accepts empty device strings and an empty optional terms array", async () => {
    expect(
      await post("user/device", 201, { fcm_token: "", os: "", version: "" }),
    ).toEqual({ result: "OK" });
    expect(await post("user/consent", 201, { optional_terms: [] })).toEqual({
      result: "OK",
    });
  });

  it("keeps an empty refresh token unauthorized", async () => {
    await post("user/refresh", 401, { refresh_token: "" });
  });

  it("accepts the app's UTC ISO strings for the departure window", async () => {
    travelTo(new Date("2030-01-01T00:00:00Z"));
    const futureUser = await ctx.login("future-validation");
    const response = await ctx.post("/api/v1/pot/create", futureUser, {
      route_id: routeId,
      starts_at: "2030-01-01T01:00:00Z",
      ends_at: "2030-01-01T03:00:00Z",
      max_count: 3,
    });
    expect(response.result).toBe("OK");
  });
});
