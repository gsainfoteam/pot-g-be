import { BadRequestException } from "@nestjs/common";
import { mock, mockDatabase } from "../../test/support/mock";
import { AdminRouteService } from "./admin-route.service";

describe("AdminRouteService", () => {
  const stop = (pk: string) => ({
    pk,
    nameKor: pk,
    nameEng: pk,
    lat: 1,
    lng: 2,
  });
  const route = {
    pk: "route",
    shortNameKor: "송정",
    shortNameEng: "SJ",
    isDeleted: false,
    delayCheckEnabled: false,
    fromStop: stop("a"),
    toStop: stop("b"),
  };

  function setup() {
    const { dbService, transaction } = mockDatabase();
    const routes = mock<any>();
    const routeAdmin = mock<any>();
    const stops = mock<any>();
    const cache = mock<any>();
    stops.findByPk.mockImplementation(async (pk: string) => stop(pk));
    stops.insert.mockImplementation(async (row: object) => ({
      pk: "new",
      ...row,
    }));
    stops.update.mockImplementation(async (row: object) => row);
    routeAdmin.insert.mockImplementation(async (row: any) => ({
      ...route,
      ...row,
      pk: row.shortNameKor,
    }));
    routeAdmin.update.mockImplementation(
      async (_: string, changes: object) => ({
        ...changes,
      }),
    );
    routes.findByPk.mockResolvedValue(route);
    const service = new AdminRouteService(
      dbService,
      routes,
      routeAdmin,
      stops,
      cache,
    );
    return { service, transaction, routes, routeAdmin, stops, cache };
  }

  it("lists routes and stops", async () => {
    const { service, routes, stops } = setup();
    routes.findAllWithStops.mockResolvedValue([route]);
    stops.findAll.mockResolvedValue([stop("a")]);
    await expect(service.listRoutes()).resolves.toMatchObject([
      { pk: "route", from_stop: { pk: "a" }, to_stop: { pk: "b" } },
    ]);
    await expect(service.listStops()).resolves.toMatchObject([{ pk: "a" }]);
  });

  it("refreshes the search cache after a stop changes", async () => {
    const { service, cache, stops } = setup();
    await service.createStop({
      name_kor: "k",
      name_eng: "e",
      lat: 1,
      lng: 2,
    } as never);
    await expect(
      service.updateStop("a", { name_kor: "k", name_eng: "e" } as never),
    ).resolves.toMatchObject({ lat: 1, lng: 2 });
    expect(cache.cacheData).toHaveBeenCalledTimes(2);

    stops.findByPk.mockResolvedValue(null);
    await expect(service.updateStop("x", {} as never)).rejects.toBeInstanceOf(
      BadRequestException,
    );
  });

  describe("createRoute", () => {
    const req = {
      from_stop_pk: "a",
      to_stop_pk: "b",
      short_name_kor: "f",
      short_name_eng: "f",
      reverse_short_name_kor: "r",
      reverse_short_name_eng: "r",
    };

    it("creates both directions", async () => {
      const { service, cache, routeAdmin } = setup();
      await expect(service.createRoute(req)).resolves.toMatchObject([
        { short_name_kor: "f", from_stop: { pk: "a" }, to_stop: { pk: "b" } },
        { short_name_kor: "r", from_stop: { pk: "b" }, to_stop: { pk: "a" } },
      ]);
      expect(routeAdmin.insert.mock.calls.map(([row]) => row)).toMatchObject([
        { fromStopFk: "a", toStopFk: "b" },
        { fromStopFk: "b", toStopFk: "a" },
      ]);
      expect(cache.cacheData).toHaveBeenCalled();
    });

    it.each([
      ["the same stop twice", { to_stop_pk: "a" }, null],
      ["a missing departure", {}, "a"],
      ["a missing arrival", {}, "b"],
    ])("rejects %s", async (_, overrides, missing) => {
      const { service, stops, transaction } = setup();
      stops.findByPk.mockImplementation(async (pk: string) =>
        pk === missing ? null : stop(pk),
      );
      await expect(
        service.createRoute({ ...req, ...overrides }),
      ).rejects.toBeInstanceOf(BadRequestException);
      expect(transaction).not.toHaveBeenCalled();
    });
  });

  it.each([
    [
      "name",
      (s: AdminRouteService) =>
        s.updateRouteName("route", {
          short_name_kor: "n",
          short_name_eng: "n",
        }),
      1,
    ],
    [
      "deleted flag",
      (s: AdminRouteService) =>
        s.updateRouteDeleted("route", { is_deleted: true }),
      1,
    ],
    [
      "delay check",
      (s: AdminRouteService) =>
        s.updateRouteDelayCheck("route", { delay_check_enabled: true }),
      0,
    ],
  ])("updates the route %s", async (_, update, cacheRefreshes) => {
    const { service, cache, routeAdmin } = setup();
    await expect(update(service)).resolves.toMatchObject({ pk: "route" });
    expect(routeAdmin.update).toHaveBeenCalled();
    expect(cache.cacheData).toHaveBeenCalledTimes(cacheRefreshes);
  });

  it("rejects updating a missing route", async () => {
    const { service, routes, routeAdmin } = setup();
    routes.findByPk.mockResolvedValue(null);
    await expect(
      service.updateRouteDeleted("x", { is_deleted: true }),
    ).rejects.toBeInstanceOf(BadRequestException);
    expect(routeAdmin.update).not.toHaveBeenCalled();
  });
});
