import { mock } from "../../test/support/mock";
import { PotGDiscoveryService } from "./discovery.service";
import { RouteService } from "./route.service";

describe("discovery", () => {
  const stop = (pk: string) => ({ pk, nameKor: pk, lat: 1, lng: 2 });
  const route = (pk: string, isDeleted = false) => ({
    pk,
    isDeleted,
    fromStopFk: "a",
    toStopFk: "b",
    fromStop: stop("a"),
    toStop: stop("b"),
  });

  async function setup() {
    const routes = mock<any>();
    const stops = mock<any>();
    const rooms = mock<any>();
    routes.findAllWithStops.mockResolvedValue([
      route("live"),
      route("gone", true),
    ]);
    stops.findAll.mockResolvedValue([stop("a")]);
    const routeService = new RouteService(routes, stops);
    await routeService.onModuleInit();
    const service = new PotGDiscoveryService(routeService, rooms);
    return { service, routeService, rooms };
  }

  it("hides deleted routes from lists but still resolves them", async () => {
    const { service, routeService } = await setup();
    await expect(service.getRoutes()).resolves.toEqual([
      {
        id: "live",
        from: { id: "a", name: "a", lat: 1, lng: 2 },
        to: { id: "b", name: "b", lat: 1, lng: 2 },
      },
    ]);
    expect(routeService.getRouteById("gone")).toBeDefined();
    await expect(service.getStops()).resolves.toEqual([
      { id: "a", name: "a", lat: 1, lng: 2 },
    ]);
  });

  it("pages pot search results", async () => {
    const { service, rooms } = await setup();
    const room = {
      pk: "p",
      name: "n",
      routeFk: "live",
      startsAt: new Date("2026-11-01T00:00:00Z"),
      endsAt: new Date("2026-11-01T01:00:00Z"),
      maxCapacity: 4,
    };
    rooms.searchPotList.mockResolvedValue([
      room,
      { ...room, currentUserCount: 3 },
    ]);
    rooms.countPotList.mockResolvedValue(2);
    await expect(
      service.searchPotList({ offset: 0, limit: 10 } as never),
    ).resolves.toMatchObject({
      total: 2,
      offset: 0,
      limit: 10,
      list: [
        { current: 1, starts_at: "2026-11-01T09:00:00+09:00" },
        { current: 3 },
      ],
    });
  });
});
