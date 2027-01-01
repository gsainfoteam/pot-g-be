import { ForbiddenException, NotFoundException } from "@nestjs/common";
import { addHours, subHours } from "date-fns";
import { PotCreateEventV1 } from "@src/pot/event/v1/pot-create-event";
import { PotEventReducer } from "@src/pot/event/pot-event-reducer";
import { BaseResultDto } from "@src/global/dto/base-result.dto";
import { mock } from "../../test/support/mock";
import { makePot } from "../../test/support/pot";
import { AdminPotService } from "./admin-pot.service";

describe("AdminPotService", () => {
  const hostPk = "abcdef01-2345-4678-8abc-def012345678";
  const room = (overrides = {}) => ({
    pk: "pot-1",
    name: "송정1234",
    routeFk: "route-1",
    isArchived: false,
    isDeleted: false,
    isDepartureConfirmed: false,
    maxCapacity: 4,
    ...overrides,
  });
  const createEvent = () =>
    PotCreateEventV1.generatePotCreateEvent(
      "pot-1",
      new Date(),
      {
        potRoomPk: "pot-1",
        name: "송정1234",
        createUserId: hostPk,
        routePk: "route-1",
        maxCapacity: 4,
        departureAvailableStartTime: addHours(new Date(), 1),
        departureAvailableEndTime: addHours(new Date(), 2),
        createAt: new Date(),
        updateAt: new Date(),
      },
      1,
    );

  function setup() {
    const potRooms = mock<any>();
    const events = mock<any>();
    const reports = mock<any>();
    const viewLogs = mock<any>();
    const routes = mock<any>();
    const users = mock<any>();
    const pots = mock<any>();
    routes.findAllWithStops.mockResolvedValue([
      { pk: "route-1", shortNameKor: "송정" },
    ]);
    potRooms.findByPk.mockResolvedValue(room());
    potRooms.findAllWithDeparture.mockResolvedValue([room()]);
    users.getUserProfileByPks.mockResolvedValue([
      { pk: hostPk, name: "Host", isDeleted: true },
    ]);
    const service = new AdminPotService(
      potRooms,
      events,
      reports,
      viewLogs,
      routes,
      users,
      pots,
    );
    return { service, potRooms, events, reports, viewLogs, users, pots };
  }

  it.each([
    [{ isDeleted: true }, "DELETED"],
    [{ isArchived: true }, "ARCHIVED"],
    [{ isDepartureConfirmed: true }, "CONFIRMED"],
    [{}, "BEFORE_CONFIRMED"],
  ])("lists a room with %o as %s", async (overrides, status) => {
    const { service, potRooms } = setup();
    potRooms.findAllWithDeparture.mockResolvedValue([room(overrides)]);
    potRooms.countForAdmin.mockResolvedValue(1);
    await expect(
      service.listAll({ page: 0, size: 10 } as never),
    ).resolves.toMatchObject({
      total: 1,
      items: [{ status, route_name: "송정", current: 0 }],
    });
  });

  it("separates active and overdue queries", async () => {
    const { service, potRooms } = setup();
    await service.listActive({ page: 0, size: 10 } as never);
    expect(potRooms.countForAdmin).toHaveBeenCalledWith(
      expect.objectContaining({ activeOnly: true }),
    );
    await service.listOverdue({ search: "s" });
    expect(potRooms.findAllWithDeparture).toHaveBeenLastCalledWith({
      search: "s",
      overdueBefore: expect.any(Date),
    });
  });

  it("builds the detail from events and marks withdrawn users", async () => {
    const { service, events, reports } = setup();
    events.findEventsWithoutChat.mockResolvedValue([createEvent()]);
    reports.existsByPotRoomPk.mockResolvedValue(true);
    await expect(service.getDetail("pot-1")).resolves.toMatchObject({
      status: "BEFORE_CONFIRMED",
      is_reported: true,
      host_user_pk: hostPk,
      accounting: null,
      users: { [hostPk]: "Host (withdrawn)" },
      events: [{ event_type: "create_v1" }],
    });
  });

  it.each([
    ["ARCHIVED", { isArchived: true }],
    ["CONFIRMED", { departureTime: addHours(new Date(), 1) }],
    ["DEPARTED", { departureTime: subHours(new Date(), 1) }],
    [
      "WAIT_ACCOUNTING",
      {
        departureTime: subHours(new Date(), 1),
        accountingRequestUserId: "host",
        accountingRequestedUserPks: ["guest"],
      },
    ],
    [
      "ACCOUNTING_DONE",
      {
        departureTime: subHours(new Date(), 1),
        accountingRequestUserId: "host",
      },
    ],
  ])("resolves a detail status of %s", async (status, state) => {
    const { service, events } = setup();
    events.findEventsWithoutChat.mockResolvedValue([]);
    jest
      .spyOn(PotEventReducer, "reduceFromInitial")
      .mockReturnValueOnce(makePot(state));
    await expect(service.getDetail("pot-1")).resolves.toMatchObject({ status });
  });

  describe("getChat", () => {
    it("404s on a missing pot", async () => {
      const { service, potRooms } = setup();
      potRooms.findByPk.mockResolvedValue(null);
      await expect(service.getDetail("x")).rejects.toBeInstanceOf(
        NotFoundException,
      );
      await expect(service.getChat("x", "a")).rejects.toBeInstanceOf(
        NotFoundException,
      );
    });

    it("only opens reported pots", async () => {
      const { service, viewLogs, events } = setup();
      await expect(service.getChat("pot-1", "a")).rejects.toBeInstanceOf(
        ForbiddenException,
      );
      expect(viewLogs.insert).not.toHaveBeenCalled();
      expect(events.findChatEvents).not.toHaveBeenCalled();
    });

    it("logs the view and returns the messages", async () => {
      const { service, reports, viewLogs, events } = setup();
      reports.existsByPotRoomPk.mockResolvedValue(true);
      events.findChatEvents.mockResolvedValue([
        {
          id: 1,
          timestamp: new Date(),
          data: { userPk: hostPk, message: "m" },
        },
      ]);
      await expect(service.getChat("pot-1", "admin")).resolves.toMatchObject({
        users: { [hostPk]: "Host (withdrawn)" },
        messages: [{ user_pk: hostPk, message: "m" }],
      });
      expect(viewLogs.insert).toHaveBeenCalledWith("pot-1", "admin");
    });
  });

  it("archives only settled pots that are still open", async () => {
    const { service, potRooms, events, pots } = setup();
    potRooms.findAllWithDeparture.mockResolvedValue([
      room({ pk: "done" }),
      room({ pk: "waiting" }),
      room({ pk: "empty" }),
      room({ pk: "deleted", isDeleted: true }),
    ]);
    events.findEventsWithoutChat.mockImplementation(async (pk: string) =>
      pk === "empty" ? [] : [pk],
    );
    jest
      .spyOn(PotEventReducer, "reduceFromInitial")
      .mockImplementation(([pk]: any) =>
        makePot({
          pk,
          accountingRequestUserId: "host",
          accountingRequestedUserPks: pk === "done" ? [] : ["guest"],
        }),
      );
    pots.archivePot.mockResolvedValue(BaseResultDto.OK);

    await expect(service.archiveZeroTargetAccountingPots()).resolves.toEqual({
      archived_count: 1,
      archived_pot_pks: ["done"],
    });
    jest.restoreAllMocks();
  });

  it("reports already archived pots when a later one fails", async () => {
    const { service, potRooms, events, pots } = setup();
    potRooms.findAllWithDeparture.mockResolvedValue([
      room({ pk: "first" }),
      room({ pk: "second" }),
    ]);
    events.findEventsWithoutChat.mockImplementation(async (pk: string) => [pk]);
    jest
      .spyOn(PotEventReducer, "reduceFromInitial")
      .mockImplementation(([pk]: any) =>
        makePot({
          pk,
          accountingRequestUserId: "host",
          accountingRequestedUserPks: [],
        }),
      );
    pots.archivePot
      .mockResolvedValueOnce(BaseResultDto.OK)
      .mockRejectedValueOnce(new Error("boom"));

    await expect(
      service.archiveZeroTargetAccountingPots(),
    ).rejects.toMatchObject({
      auditAfter: { archived_pot_pks: ["first"] },
    });
    jest.restoreAllMocks();
  });
});
