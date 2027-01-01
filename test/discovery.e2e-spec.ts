import { createE2eApp, E2eContext, E2eUser } from "./support/app";

const HOUR = 60 * 60_000;

describe("pot search", () => {
  let ctx: E2eContext;
  let host: E2eUser;
  let guest: E2eUser;
  let routes: { id: string }[];
  let early: string;
  let late: string;
  let other: string;
  const base = Date.now();
  const at = (hours: number) => new Date(base + hours * HOUR).toISOString();

  async function createPot(routeId: string, from: number, to: number) {
    const res = await ctx.post("/api/v1/pot/create", host, {
      route_id: routeId,
      starts_at: at(from),
      ends_at: at(to),
      max_count: 4,
    });
    return res.id as string;
  }

  async function search(query: Record<string, string | number> = {}) {
    const params = new URLSearchParams(
      Object.entries(query).map(([k, v]) => [k, String(v)]),
    );
    const page = await ctx.get(`/api/v1/discovery/list?${params}`);
    return { ...page, ids: page.list.map((p: { id: string }) => p.id) };
  }

  beforeAll(async () => {
    ctx = await createE2eApp();
    await ctx.reset();
    host = await ctx.login("host");
    guest = await ctx.login("guest");
    routes = await ctx.get("/api/v1/discovery/route");
    late = await createPot(routes[0].id, 30, 32);
    early = await createPot(routes[0].id, 2, 4);
    other = await createPot(routes[1].id, 10, 12);
    await ctx.post(`/api/v1/pot/${early}/in`, guest);
  });

  afterAll(() => ctx.close());

  it("orders by start time and counts members", async () => {
    const page = await search();

    expect(page.ids).toEqual([early, other, late]);
    expect(page.total).toBe(3);
    expect(page.list.map((p: { current: number }) => p.current)).toEqual([
      2, 1, 1,
    ]);
  });

  it("filters by route and time window", async () => {
    expect((await search({ route_id: routes[1].id })).ids).toEqual([other]);
    // ends_at 이 starts_at 이후이고 starts_at 이 ends_at 이전인 팟
    const window = await search({ starts_at: at(3), ends_at: at(11) });
    expect(window.ids).toEqual([early, other]);
    expect(window.total).toBe(2);
    // starts_at 전에 끝나는 팟은 빠짐
    expect((await search({ starts_at: at(5), ends_at: at(11) })).ids).toEqual([
      other,
    ]);
  });

  it("pages with offset as a page number", async () => {
    const page = await search({ offset: 1, limit: 2 });

    expect(page.ids).toEqual([late]);
    expect(page.total).toBe(3);
  });

  it("hides departure-confirmed and archived pots", async () => {
    await ctx.post(`/api/v1/pot/${early}/departure/confirm`, host, {
      departure_time: at(3),
    });
    await ctx.post(`/api/v1/pot/${other}/out`, host);

    const page = await search();
    expect(page.ids).toEqual([late]);
    expect(page.total).toBe(1);
  });
});
