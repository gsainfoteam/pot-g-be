import { BadRequestException, ForbiddenException } from "@nestjs/common";
import { addHours, addMinutes, subHours } from "date-fns";
import { makePot } from "../../test/support/pot";
import { mock, mockDatabase, userContext } from "../../test/support/mock";
import { Pot } from "@src/pot/model/pot";
import { PotService } from "./pot.service";

describe("PotService", () => {
  const ctx = userContext;

  function setup(pot: Pot | null = makePot()) {
    const { dbService, transaction, tx } = mockDatabase();
    const route = { pk: "route-1", shortNameKor: "송정" };
    const routeService = mock<any>({
      getRoutesWithStops: jest.fn(() => [route]),
      getRouteById: jest.fn(() => route),
      routeEntityToDto: jest.fn(() => ({ id: "route-1" })),
    });
    const broadcasting = mock<any>();
    const fofo = mock<any>({
      getFofoChatMsgByType: jest.fn((type: string) => type),
      resolveSendAt: jest.fn(() => addHours(new Date(), 1)),
      reservationCreated$: { next: jest.fn() },
    });
    const potRoom = mock<any>();
    potRoom.lockByPk.mockResolvedValue({});
    const potEvent = mock<any>();
    potEvent.findByIdWithoutChat.mockResolvedValue(pot ?? new Pot());
    const userPotRoom = mock<any>();
    const user = mock<any>();
    const report = mock<any>();
    const slack = mock<any>();
    slack.sendText.mockResolvedValue(undefined);
    const delayCheck = mock<any>();
    const service = new PotService(
      dbService,
      routeService,
      broadcasting,
      fofo,
      potRoom,
      potEvent,
      userPotRoom,
      user,
      report,
      slack,
      delayCheck,
    );
    return {
      service,
      transaction,
      tx,
      broadcasting,
      fofo,
      potRoom,
      potEvent,
      userPotRoom,
      user,
      report,
      slack,
      delayCheck,
    };
  }

  const savedTypes = (potEvent: any) =>
    potEvent.saveEvent.mock.calls.map(([event]: any) => event.eventType);

  describe("createPot", () => {
    const req = () => ({
      route_id: "route-1",
      max_count: 4,
      starts_at: addHours(new Date(), 2),
      ends_at: addHours(new Date(), 3),
    });

    it("stores the room, event and host, and reserves reminders", async () => {
      const { service, potRoom, potEvent, userPotRoom, fofo } = setup();

      const result = await service.createPot(req() as never, ctx("host"));

      const room = potRoom.insert.mock.calls[0][0];
      expect(result).toMatchObject({ id: room.pk });
      expect(room.name).toBe("송정" + room.pk.slice(0, 4));
      expect(savedTypes(potEvent)).toEqual(["create_v1"]);
      expect(userPotRoom.insert).toHaveBeenCalledWith(
        expect.objectContaining({ userFk: "host", isHost: true }),
        expect.anything(),
      );
      expect(fofo.getFofoChatMsgByType).toHaveBeenCalledWith(
        "popo-departure-confirm-request-v1",
      );
    });

    it("rejects an unknown route", async () => {
      const { service, transaction } = setup();
      await expect(
        service.createPot({ ...req(), route_id: "nope" } as never, ctx("host")),
      ).rejects.toBeInstanceOf(BadRequestException);
      expect(transaction).not.toHaveBeenCalled();
    });

    it("returns the domain error without writing", async () => {
      const { service, transaction } = setup();
      await expect(
        service.createPot({ ...req(), max_count: 9 } as never, ctx("host")),
      ).resolves.toEqual({ result: "InvalidCapacity" });
      expect(transaction).not.toHaveBeenCalled();
    });
  });

  it.each([
    ["enterPot", (s: PotService) => s.enterPot("pot-1", ctx("x"))],
    ["leavePot", (s: PotService) => s.leavePot("pot-1", ctx("x"))],
    [
      "kickUserFromPot",
      (s: PotService) => s.kickUserFromPot("pot-1", "guest", ctx("host")),
    ],
    [
      "confirmDepartureTime",
      (s: PotService) =>
        s.confirmDepartureTime(
          "pot-1",
          { departure_time: new Date() },
          ctx("host"),
        ),
    ],
    [
      "saveChat",
      (s: PotService) =>
        s.saveChat({ potRoomPk: "pot-1", message: "hi" } as never, "x", "n"),
    ],
  ])("%s reports a missing pot", async (_, call) => {
    const { service, potEvent, broadcasting } = setup(null);
    await expect(call(service)).resolves.toEqual({ result: "PotNotExist" });
    expect(potEvent.saveEvent).not.toHaveBeenCalled();
    expect(broadcasting.asyncBroadcastPotEvent).not.toHaveBeenCalled();
  });

  describe("enterPot", () => {
    it("adds the user and tells the existing members", async () => {
      const { service, potEvent, userPotRoom, broadcasting } = setup();
      await expect(service.enterPot("pot-1", ctx("new"))).resolves.toEqual({
        result: "OK",
      });
      expect(savedTypes(potEvent)).toEqual(["user_in_v1"]);
      expect(userPotRoom.insert).toHaveBeenCalled();
      expect(broadcasting.asyncBroadcastPotEvent).toHaveBeenCalledWith(
        expect.objectContaining({ event_type: "user_in_v1" }),
        ["host", "guest"],
        "송정1234",
      );
    });

    it("does nothing for a member", async () => {
      const { service, potEvent, broadcasting } = setup();
      await expect(service.enterPot("pot-1", ctx("guest"))).resolves.toEqual({
        result: "OK",
      });
      expect(potEvent.saveEvent).not.toHaveBeenCalled();
      expect(broadcasting.asyncBroadcastPotEvent).not.toHaveBeenCalled();
    });

    it("refuses a full pot", async () => {
      const { service, potEvent } = setup(makePot({ maxCapacity: 2 }));
      await expect(service.enterPot("pot-1", ctx("new"))).resolves.toEqual({
        result: "PotFull",
      });
      expect(potEvent.saveEvent).not.toHaveBeenCalled();
    });
  });

  describe("leavePot", () => {
    it("moves the host flag when the host leaves", async () => {
      const { service, userPotRoom, tx } = setup();
      await service.leavePot("pot-1", ctx("host"));
      expect(userPotRoom.updateHostStatus.mock.calls).toEqual([
        ["pot-1", "host", false, tx],
        ["pot-1", "guest", true, tx],
      ]);
    });

    it("archives the pot when the last member leaves", async () => {
      const { service, potRoom, fofo, potEvent } = setup(
        makePot({ joinedUserPks: ["host"] }),
      );
      await service.leavePot("pot-1", ctx("host"));
      expect(potRoom.archivePotRoom).toHaveBeenCalled();
      expect(fofo.deleteAllFofoChatReservationInTransaction).toHaveBeenCalled();
      expect(savedTypes(potEvent)).toEqual(["user_leave_v1", "archive_v1"]);
    });

    it("refuses a non-member", async () => {
      const { service, potEvent } = setup();
      await expect(service.leavePot("pot-1", ctx("x"))).resolves.toEqual({
        result: "UserNotInPot",
      });
      expect(potEvent.saveEvent).not.toHaveBeenCalled();
    });
  });

  describe("leaveUserFromAllPot", () => {
    it("locks and leaves every active pot in pk order", async () => {
      const { service, potRoom, broadcasting, potEvent, tx } = setup();
      potRoom.getUserPotRoomList.mockResolvedValue([
        { pk: "pot-2", isArchived: false },
        { pk: "old", isArchived: true },
        { pk: "pot-1", isArchived: false },
      ]);
      potEvent.findByIdWithoutChat.mockImplementation((pk: string) =>
        makePot({ pk }),
      );

      await expect(
        service.leaveUserFromAllPot("host", tx as never),
      ).resolves.toEqual({
        leaves: expect.arrayContaining([
          expect.objectContaining({
            pot: expect.objectContaining({ pk: "pot-1" }),
          }),
          expect.objectContaining({
            pot: expect.objectContaining({ pk: "pot-2" }),
          }),
        ]),
      });
      expect(potRoom.lockByPk.mock.calls).toEqual([
        ["pot-1", tx],
        ["pot-2", tx],
      ]);
      expect(savedTypes(potEvent)).toEqual(["user_leave_v1", "user_leave_v1"]);
      expect(broadcasting.asyncBroadcastPotEvent).not.toHaveBeenCalled();
    });

    it("stops at the first pot that cannot be left", async () => {
      const { service, potRoom, broadcasting, tx } = setup(
        makePot({ departureTime: subHours(new Date(), 1) }),
      );
      potRoom.getUserPotRoomList.mockResolvedValue([
        { pk: "pot-1", isArchived: false },
      ]);
      await expect(
        service.leaveUserFromAllPot("guest", tx as never),
      ).resolves.toEqual({ result: "AfterDepartureConfirmed" });
      expect(broadcasting.asyncBroadcastPotEvent).not.toHaveBeenCalled();
    });
  });

  describe("kickUserFromPot", () => {
    it("removes the target and notifies them too", async () => {
      const { service, userPotRoom, broadcasting, tx } = setup();
      await service.kickUserFromPot("pot-1", "guest", ctx("host"));
      expect(userPotRoom.deleteByPotRoomFkAndUserFk).toHaveBeenCalledWith(
        "pot-1",
        "guest",
        tx,
      );
      expect(broadcasting.asyncBroadcastPotEvent.mock.calls[0][1]).toEqual([
        "host",
        "guest",
      ]);
    });

    it("is host only", async () => {
      const { service } = setup();
      await expect(
        service.kickUserFromPot("pot-1", "host", ctx("guest")),
      ).resolves.toEqual({ result: "NotAHost" });
    });
  });

  describe("confirmDepartureTime", () => {
    const openRoom = {
      isDeleted: false,
      isArchived: false,
      isDepartureConfirmed: false,
    };

    it.each([
      ["sends the taxi reminder now", -1, "asyncSendFofoChatMsgToPotRoom", 2],
      ["reserves the taxi reminder", 1, "asyncReserveFofoChatMsg", 1],
    ])("%s", async (_, offsetHours, method, times) => {
      const { service, potRoom, fofo, delayCheck } = setup();
      potRoom.lockByPk.mockResolvedValue(openRoom);
      fofo.resolveSendAt.mockReturnValue(addHours(new Date(), offsetHours));
      delayCheck.reserveIfEligible.mockResolvedValue({ pk: "reservation" });

      await expect(
        service.confirmDepartureTime(
          "pot-1",
          { departure_time: addMinutes(new Date(), 90) },
          ctx("host"),
        ),
      ).resolves.toEqual({ result: "OK" });

      expect(potRoom.setDepartureTime).toHaveBeenCalled();
      expect(fofo.reservationCreated$.next).toHaveBeenCalledWith({
        pk: "reservation",
      });
      expect(fofo[method]).toHaveBeenCalledTimes(times);
      expect(fofo.asyncDeleteFofoChatReservation).toHaveBeenCalledTimes(2);
      expect(fofo.asyncReserveFofoChatMsgFromAnchor).toHaveBeenCalled();
    });

    it.each([
      [null, "PotAlreadyClosed"],
      [{ ...openRoom, isArchived: true }, "PotAlreadyClosed"],
      [{ ...openRoom, isDepartureConfirmed: true }, "AfterDepartureConfirmed"],
    ])("rechecks the locked room %#", async (room, result) => {
      const { service, potRoom, potEvent, broadcasting } = setup();
      potRoom.lockByPk.mockResolvedValue(room);
      await expect(
        service.confirmDepartureTime(
          "pot-1",
          { departure_time: addHours(new Date(), 2) },
          ctx("host"),
        ),
      ).resolves.toEqual({ result });
      expect(potEvent.saveEvent).not.toHaveBeenCalled();
      expect(broadcasting.asyncBroadcastPotEvent).not.toHaveBeenCalled();
    });
  });

  describe("reportUser", () => {
    const req = { report_target_id: "guest", reason: "no show" };

    it("stores the report even if Slack fails", async () => {
      const { service, report, slack } = setup();
      slack.sendText.mockRejectedValue(new Error("down"));
      await expect(
        service.reportUser("pot-1", req, ctx("host")),
      ).resolves.toEqual({ result: "OK" });
      expect(report.insert).toHaveBeenCalledWith(
        expect.objectContaining({ userFk: "host", targetUserFk: "guest" }),
        expect.anything(),
      );
    });

    it.each([
      ["missing pot", null, "host", "guest", BadRequestException],
      ["outsider", makePot(), "x", "guest", ForbiddenException],
      ["stranger target", makePot(), "host", "x", BadRequestException],
    ])("rejects a %s", async (_, pot, userId, target, error) => {
      const { service, report } = setup(pot);
      await expect(
        service.reportUser(
          "pot-1",
          { report_target_id: target, reason: "r" },
          ctx(userId),
        ),
      ).rejects.toBeInstanceOf(error);
      expect(report.insert).not.toHaveBeenCalled();
    });
  });

  describe("saveChat", () => {
    const req = { potRoomPk: "pot-1", message: "hi" };

    it("saves and broadcasts with the sender name", async () => {
      const { service, broadcasting, potEvent } = setup();
      await service.saveChat(req as never, "guest", "Guest");
      expect(savedTypes(potEvent)).toEqual(["chat_v1"]);
      expect(broadcasting.asyncBroadcastPotEvent.mock.calls[0][3]).toBe(
        "Guest",
      );
    });

    it("refuses a non-member", async () => {
      const { service, potEvent } = setup();
      await expect(service.saveChat(req as never, "x", "X")).resolves.toEqual({
        result: "UserNotInPot",
      });
      expect(potEvent.saveEvent).not.toHaveBeenCalled();
    });
  });

  it("reports an already closed pot instead of archiving it again", async () => {
    const { service, potRoom, broadcasting } = setup(
      makePot({ isArchived: true }),
    );
    await expect(
      service.archivePot(makePot({ isArchived: true })),
    ).resolves.toEqual({ result: "PotAlreadyClosed" });
    expect(potRoom.archivePotRoom).not.toHaveBeenCalled();
    expect(broadcasting.asyncBroadcastPotEvent).not.toHaveBeenCalled();
  });

  describe("reading pots", () => {
    const room = (overrides = {}) => ({
      pk: "pot-1",
      name: "송정1234",
      routeFk: "route-1",
      maxCapacity: 4,
      startsAt: new Date(),
      endsAt: new Date(),
      isArchived: false,
      isDepartureConfirmed: false,
      pot: makePot(),
      ...overrides,
    });
    const profiles = [
      { pk: "host", name: "H", isDeleted: false },
      { pk: "guest", name: "G", isDeleted: true },
      { pk: "gone", name: "L", isDeleted: false },
    ];

    it("splits my pots into active and archived", async () => {
      const { service, potRoom } = setup();
      potRoom.getUserPotRoomList.mockResolvedValue([
        room(),
        room({
          pk: "old",
          isArchived: true,
          isDepartureConfirmed: true,
          pot: makePot({ departureTime: new Date() }),
        }),
      ]);
      const result = await service.getMyPot(ctx("host"));
      expect(result.pot_list.map((p) => p.id)).toEqual(["pot-1"]);
      expect(result.archived_pot_list.map((p) => p.id)).toEqual(["old"]);
    });

    it("hides the names of withdrawn users in pot info", async () => {
      const { service, potRoom, user } = setup();
      potRoom.getPotRoomInfoByPk.mockResolvedValue(
        room({
          pot: makePot({
            accountingRequestedUserPks: ["guest"],
            accountingConfirmedUserPks: ["gone"],
          }),
        }),
      );
      user.getUserProfileByPks.mockResolvedValue(profiles);
      const info = await service.getPotInfo("pot-1", ctx("host"));
      expect(info.users_info.users).toEqual([
        { id: "host", name: "H", is_host: true, is_in_pot: true },
        { id: "guest", name: "unknown", is_host: false, is_in_pot: true },
        { id: "gone", name: "L", is_host: false, is_in_pot: false },
      ]);
      expect(info.accounting_info.accounting_results).toEqual([
        { user_pk: "guest", accounting_done: false },
        { user_pk: "gone", accounting_done: true },
      ]);
    });

    it("lists only present, active users in the overview", async () => {
      const { service, potRoom, user } = setup();
      potRoom.getPotRoomInfoByPk.mockResolvedValue(room());
      user.getUserProfileByPks.mockResolvedValue(profiles);
      const overview = await service.getPotOverview("pot-1");
      expect(overview.users_info.users.map((u) => u.id)).toEqual(["host"]);
    });

    it("guards pot info and overview", async () => {
      const { service, potRoom } = setup();
      potRoom.getPotRoomInfoByPk.mockResolvedValue(null);
      await expect(service.getPotInfo("p", ctx("host"))).rejects.toBeInstanceOf(
        BadRequestException,
      );
      await expect(service.getPotOverview("p")).rejects.toBeInstanceOf(
        BadRequestException,
      );
      potRoom.getPotRoomInfoByPk.mockResolvedValue(room());
      await expect(service.getPotInfo("p", ctx("x"))).rejects.toBeInstanceOf(
        ForbiddenException,
      );
    });

    it("returns events oldest first without the one the client has", async () => {
      const { service, potEvent, userPotRoom } = setup();
      userPotRoom.existsByPotRoomFkAndUserFk.mockResolvedValue(true);
      const event = (id: number) => ({
        id,
        potRoomPk: "pot-1",
        timestamp: new Date(id * 1000),
        eventType: "chat_v1",
        toDto: () => ({}),
      });
      potEvent.getEventsByPotPkWithLimit.mockResolvedValue([
        event(1),
        event(3),
        event(2),
      ]);
      const result = await service.getPotEvents(
        "pot-1",
        { starts_from: 1, except: 1, limit: 10 } as never,
        ctx("host"),
      );
      expect(result.events.map((e) => e.id)).toEqual([2, 3]);
    });

    it("handles no events and outsiders", async () => {
      const { service, potEvent, userPotRoom } = setup();
      userPotRoom.existsByPotRoomFkAndUserFk.mockResolvedValue(true);
      potEvent.getEventsByPotPkWithLimit.mockResolvedValue([]);
      await expect(
        service.getPotEvents("pot-1", { limit: 10 } as never, ctx("host")),
      ).resolves.toEqual({ events: [] });
      userPotRoom.existsByPotRoomFkAndUserFk.mockResolvedValue(false);
      await expect(
        service.getPotEvents("pot-1", { limit: 10 } as never, ctx("x")),
      ).rejects.toBeInstanceOf(ForbiddenException);
    });
  });
});
