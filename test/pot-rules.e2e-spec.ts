import { createE2eApp, E2eContext, E2eUser } from "./support/app";
import { eq } from "drizzle-orm";
import { report } from "@drizzle-schema/report";

const HOUR = 60 * 60_000;
const UNKNOWN = "00000000-0000-4000-8000-000000000000";

describe("pot rules: rejected requests, kick and report", () => {
  let ctx: E2eContext;
  let routeId: string;
  let host: E2eUser;
  let guest: E2eUser;
  let outsider: E2eUser;

  const at = (hours: number) => new Date(Date.now() + hours * HOUR);
  const post = (user: E2eUser, path: string, body: object = {}) =>
    ctx.call("post", `/api/v1/pot/${path}`, 201, user.token, body);
  const result = async (user: E2eUser, path: string, body: object = {}) =>
    (await post(user, path, body)).result;
  const create = (overrides: object = {}) => ({
    route_id: routeId,
    starts_at: at(1),
    ends_at: at(3),
    max_count: 3,
    ...overrides,
  });
  const newPot = async () => {
    const { id } = await post(host, "create", create());
    await post(guest, `${id}/in`);
    return id as string;
  };

  beforeAll(async () => {
    ctx = await createE2eApp();
    await ctx.reset();
    host = await ctx.login("host");
    guest = await ctx.login("guest");
    outsider = await ctx.login("outsider");
    routeId = (await ctx.call("get", "/api/v1/discovery/route", 200))[0].id;
  });

  afterAll(() => ctx.close());

  it.each([
    ["InvalidCapacity", { max_count: 1 }],
    ["InvalidCapacity", { max_count: 5 }],
    ["DepartureAvailableBeforeNow", { starts_at: new Date(0) }],
    ["InvalidDepartureAvailableTime", { starts_at: at(5), ends_at: at(4) }],
    ["InvalidDepartureAvailableTime", { starts_at: at(1), ends_at: at(26) }],
    [
      "TooFarDepartureAvailableTime",
      { starts_at: at(15 * 24), ends_at: at(15 * 24 + 1) },
    ],
  ])("refuses to create a pot: %s %o", async (code, overrides) => {
    expect(await result(host, "create", create(overrides))).toBe(code);
  });

  it("refuses an unknown route", async () => {
    await ctx.call(
      "post",
      "/api/v1/pot/create",
      400,
      host.token,
      create({ route_id: UNKNOWN }),
    );
  });

  it("answers requests on a pot that does not exist", async () => {
    expect(await result(host, `${UNKNOWN}/in`)).toBe("PotNotExist");
    expect(await result(host, `${UNKNOWN}/out`)).toBe("PotNotExist");
    await ctx.call("get", `/api/v1/pot/${UNKNOWN}/info`, 400, host.token);
    await ctx.call("get", `/api/v1/pot/${UNKNOWN}/overview`, 400, host.token);
  });

  it("keeps non-members out of info and events but shows the overview", async () => {
    const id = await newPot();

    await ctx.call("get", `/api/v1/pot/${id}/info`, 403, outsider.token);
    await ctx.call("get", `/api/v1/pot/${id}/events`, 403, outsider.token);
    const overview = await ctx.call(
      "get",
      `/api/v1/pot/${id}/overview`,
      200,
      outsider.token,
    );
    expect(overview.users_info.current).toBe(2);
    expect(await result(outsider, `${id}/out`)).toBe("UserNotInPot");
  });

  it("treats joining twice as success without a duplicate member", async () => {
    const id = await newPot();

    expect(await result(guest, `${id}/in`)).toBe("OK");
    const info = await ctx.call(
      "get",
      `/api/v1/pot/${id}/info`,
      200,
      host.token,
    );
    expect(info.users_info.current).toBe(2);
  });

  it("lets only the host kick a member other than themselves", async () => {
    const id = await newPot();
    const kick = (user: E2eUser, target: E2eUser) =>
      result(user, `${id}/kick`, { user_id: target.id });

    expect(await kick(guest, host)).toBe("NotAHost");
    expect(await kick(host, host)).toBe("CannotKickSelf");
    expect(await kick(host, outsider)).toBe("UserNotInPot");
    expect(await kick(host, guest)).toBe("OK");
    await ctx.call("get", `/api/v1/pot/${id}/info`, 403, guest.token);
  });

  it("rejects bad departure times and locks membership once confirmed", async () => {
    const id = await newPot();
    const confirm = (user: E2eUser, time: Date) =>
      result(user, `${id}/departure/confirm`, { departure_time: time });

    expect(await confirm(guest, at(2))).toBe("NotAHost");
    expect(await confirm(host, new Date(0))).toBe("BeforeNow");
    expect(await confirm(host, at(5))).toBe("NotInAvailableTimeRange");
    await ctx.call(
      "post",
      `/api/v1/pot/${id}/departure/confirm`,
      400,
      host.token,
      { departure_time: "abc" },
    );
    expect(await confirm(host, at(2))).toBe("OK");

    expect(await result(outsider, `${id}/in`)).toBe("AfterDepartureConfirmed");
    expect(await result(guest, `${id}/out`)).toBe("AfterDepartureConfirmed");
    expect(await result(host, `${id}/kick`, { user_id: guest.id })).toBe(
      "AfterDepartureConfirmed",
    );
  });

  it("closes the pot when the last member leaves", async () => {
    const id = await newPot();
    await post(guest, `${id}/out`);
    await post(host, `${id}/out`);

    expect(await result(outsider, `${id}/in`)).toBe("PotAlreadyClosed");
  });

  it("stores a report from a member and notifies Slack", async () => {
    const id = await newPot();
    const body = { report_target_id: guest.id, reason: "no show" };
    const send = (user: E2eUser, status: number, payload: object) =>
      ctx.call("post", `/api/v1/pot/${id}/report`, status, user.token, payload);
    ctx.slack.sendText.mockClear();

    await send(outsider, 403, body);
    await send(host, 400, { ...body, report_target_id: outsider.id });
    await send(host, 400, { ...body, reason: "" });
    await send(host, 201, body);

    expect(
      await ctx.db.select().from(report).where(eq(report.potRoomFk, id)),
    ).toHaveLength(1);
    expect(ctx.slack.sendText).toHaveBeenCalledTimes(1);
  });
});
