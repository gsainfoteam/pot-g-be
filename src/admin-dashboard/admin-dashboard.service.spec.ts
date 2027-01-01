import { mock } from "../../test/support/mock";
import { AdminDashboardService } from "./admin-dashboard.service";

describe("AdminDashboardService", () => {
  function setup(totalConnections = 0) {
    const repository = mock<any>();
    const websocket = mock<any>();
    websocket.getConnectedSessionStats.mockReturnValue({ totalConnections });
    repository.getPotMatchingSummary.mockResolvedValue({
      totalCreatedPots: 3,
      confirmedPots: 2,
    });
    repository.getPassengerDistribution.mockResolvedValue([
      { passengerCount: 3, potCount: 5 },
    ]);
    repository.getPotCreationByHour.mockResolvedValue([{ hour: 9, count: 1 }]);
    repository.getPotCreationByDayOfWeek.mockResolvedValue([
      { dayOfWeek: 6, count: 2 },
    ]);
    const service = new AdminDashboardService(repository, websocket);
    return { service, repository };
  }

  it("says it is safe to deploy only with no connections", async () => {
    expect(setup(0).service.getWebsocketStatus().canDeploySafely).toBe(true);
    expect(setup(2).service.getWebsocketStatus().canDeploySafely).toBe(false);
    await expect(setup().service.getStatus()).resolves.toHaveProperty(
      "websocket.canDeploySafely",
      true,
    );
  });

  it("fills empty buckets and computes the matching rate", async () => {
    const stats = await setup().service.getStats({});
    expect(stats.summary.matchingRate).toBe(66.67);
    expect(stats.passengerDistribution).toEqual([
      { passengerCount: 2, potCount: 0 },
      { passengerCount: 3, potCount: 5 },
      { passengerCount: 4, potCount: 0 },
    ]);
    expect(stats.potsByHour).toHaveLength(24);
    expect(stats.potsByHour[9]).toEqual({ hour: 9, count: 1 });
    expect(stats.potsByDayOfWeek[6]).toEqual({ dayOfWeek: 6, count: 2 });
  });

  it("reports a zero rate with no pots", async () => {
    const { service, repository } = setup();
    repository.getPotMatchingSummary.mockResolvedValue({
      totalCreatedPots: 0,
      confirmedPots: 0,
    });
    await expect(service.getStats({})).resolves.toHaveProperty(
      "summary.matchingRate",
      0,
    );
  });

  it.each([
    [
      { from: "2026-11-01", to: "2026-11-02" },
      {
        from: new Date("2026-10-31T15:00:00.000Z"),
        to: new Date("2026-11-02T14:59:59.999Z"),
      },
    ],
    [
      { from: "2026-11-01T00:00:00Z", to: "2026-11-02T00:00:00Z" },
      {
        from: new Date("2026-11-01T00:00:00Z"),
        to: new Date("2026-11-02T00:00:00Z"),
      },
    ],
    [
      { from: "nope", to: "nope" },
      { from: undefined, to: undefined },
    ],
  ])("reads the range %o in KST", async (query, range) => {
    const { service, repository } = setup();
    await service.getStats(query);
    expect(repository.getMonthlySignups).toHaveBeenCalledWith(range);
  });
});
