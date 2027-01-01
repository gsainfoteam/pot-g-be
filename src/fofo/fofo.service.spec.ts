import { Logger } from "@nestjs/common";
import { addHours, addMinutes } from "date-fns";
import { mock, mockDatabase } from "../../test/support/mock";
import { makePot } from "../../test/support/pot";
import { FofoService } from "./fofo.service";

describe("FofoService", () => {
  const template = {
    type: "popo-accounting-reminder-v1",
    message: "hello",
    actionBtns: [],
    enabled: true,
    offsetMinutes: 30,
  } as never;

  function setup() {
    const { dbService, transaction } = mockDatabase();
    const messages = mock<any>();
    const reservations = mock<any>();
    const events = mock<any>();
    const broadcasting = mock<any>();
    const pots = mock<any>();
    const deliveries = mock<any>();
    const rooms = mock<any>();
    const routes = mock<any>();
    reservations.insert.mockImplementation(async (row: object) => row);
    reservations.findAllReadyToSend.mockResolvedValue([]);
    deliveries.findReady.mockResolvedValue([]);
    const service = new FofoService(
      dbService,
      messages,
      reservations,
      events,
      broadcasting,
      pots,
      deliveries,
      rooms,
      routes,
    );
    return {
      service,
      transaction,
      messages,
      reservations,
      events,
      broadcasting,
      pots,
      deliveries,
      rooms,
      routes,
    };
  }

  const flush = () => jest.runAllTimersAsync();

  beforeEach(() => {
    jest.useFakeTimers();
    jest.spyOn(Logger.prototype, "error").mockImplementation(() => undefined);
    jest.spyOn(Logger.prototype, "warn").mockImplementation(() => undefined);
  });
  afterEach(() => {
    jest.useRealTimers();
    jest.restoreAllMocks();
  });

  it("caches the templates on start", async () => {
    const { service, messages } = setup();
    messages.findAll.mockResolvedValue([template]);
    await service.onModuleInit();
    expect(service.getFofoChatMsgByType("popo-accounting-reminder-v1")).toEqual(
      template,
    );
    expect(service.getFofoChatMsgByType("popo-auto-archive-v1")).toBeNull();
  });

  it("does not let an older reload overwrite a newer one", async () => {
    const { service, messages } = setup();
    let releaseOld: (value: unknown[]) => void;
    messages.findAll
      .mockReturnValueOnce(new Promise((resolve) => (releaseOld = resolve)))
      .mockResolvedValueOnce([template]);
    const old = service.reloadFofoChatMsgs();
    await service.reloadFofoChatMsgs();
    releaseOld([]);
    await old;
    expect(service.getFofoChatMsgByType("popo-accounting-reminder-v1")).toEqual(
      template,
    );
  });

  it.each([
    [1, true],
    [3, false],
  ])("retries a reload after %i failures", async (failures, succeeds) => {
    const { service, messages } = setup();
    messages.findAll.mockResolvedValue([template]);
    for (let i = 0; i < failures; i++) {
      messages.findAll.mockRejectedValueOnce(new Error("db"));
    }
    const result = service.reloadFofoChatMsgs().then(
      () => true,
      () => false,
    );
    await flush();
    await expect(result).resolves.toBe(succeeds);
  });

  it("applies the template offset", () => {
    const { service } = setup();
    const anchor = new Date("2026-11-01T00:00:00Z");
    expect(service.resolveSendAt(template, anchor)).toEqual(
      addMinutes(anchor, 30),
    );
    expect(service.resolveSendAt({} as never, anchor)).toEqual(anchor);
  });

  it("keeps processing after one reservation fails", async () => {
    const { service, reservations, transaction, deliveries } = setup();
    reservations.findAllReadyToSend.mockResolvedValue([
      { pk: "a" },
      { pk: "b" },
    ]);
    transaction.mockRejectedValueOnce(new Error("db"));
    await service.processReservedFofoChatMsg();
    expect(deliveries.claim).toHaveBeenCalledWith("b");
    expect(deliveries.findReady).toHaveBeenCalled();
  });

  describe("reserving", () => {
    it("stores a future reservation and announces it", async () => {
      const { service, reservations } = setup();
      const announced = jest.fn();
      service.reservationCreated$.subscribe(announced);
      const at = addHours(new Date(), 1);
      await service.reserveFofoChatMsg(template, at, undefined, makePot());
      expect(reservations.insert).toHaveBeenCalledWith(
        expect.objectContaining({ potFk: "pot-1", sendAfter: at }),
        expect.anything(),
      );
      expect(announced).toHaveBeenCalled();
    });

    it("looks the pot up by pk and rejects a past time", async () => {
      const { service, pots } = setup();
      pots.getPot.mockResolvedValue(makePot());
      await expect(
        service.reserveFofoChatMsg(template, new Date(0), "pot-1"),
      ).rejects.toThrow("future");
      pots.getPot.mockResolvedValue(null);
      await expect(
        service.reserveFofoChatMsg(template, new Date(), "gone"),
      ).rejects.toThrow("Pot not found");
      await expect(
        service.reserveFofoChatMsg(template, new Date()),
      ).rejects.toThrow("Either pot or potPk");
    });

    it("moves a passed anchor time to the near future", async () => {
      const { service, reservations } = setup();
      service.asyncReserveFofoChatMsgFromAnchor(
        template,
        new Date(0),
        undefined,
        makePot(),
      );
      await flush();
      expect(
        reservations.insert.mock.calls[0][0].sendAfter.getTime(),
      ).toBeGreaterThan(new Date(0).getTime() + 30 * 60_000);
    });

    it("logs background failures instead of throwing", async () => {
      const { service, transaction } = setup();
      transaction.mockRejectedValue(new Error("db"));
      const pot = makePot();
      service.asyncReserveFofoChatMsg(
        template,
        addHours(new Date(), 1),
        undefined,
        pot,
      );
      service.asyncSendFofoChatMsgToPotRoom(template, undefined, pot);
      service.asyncSendFofoChatMsgToPotRoomWithDelay(
        template,
        10,
        undefined,
        pot,
      );
      service.asyncDeleteFofoChatReservation(
        "popo-accounting-reminder-v1",
        "pot-1",
      );
      await flush();
      expect(Logger.prototype.error).toHaveBeenCalled();
    });
  });

  describe("sendFofoChatMsgToPotRoom", () => {
    it("saves the event and broadcasts it", async () => {
      const { service, events, broadcasting } = setup();
      await service.sendFofoChatMsgToPotRoom(template, undefined, makePot());
      expect(events.saveEvent).toHaveBeenCalled();
      expect(broadcasting.asyncBroadcastPotEvent).toHaveBeenCalledWith(
        expect.objectContaining({ event_type: "popo_chat_v1" }),
        ["host", "guest"],
        "송정1234",
      );
    });

    it("does nothing for a disabled template", async () => {
      const { service, transaction } = setup();
      await service.sendFofoChatMsgToPotRoom(
        { ...(template as object), enabled: false } as never,
        undefined,
        makePot(),
      );
      expect(transaction).not.toHaveBeenCalled();
    });
  });

  it("announces cancelled reservations", async () => {
    const { service, reservations } = setup();
    const cancelled = jest.fn();
    service.reservationsCancelled$.subscribe(cancelled);
    await service.deleteFofoChatReservation(
      "popo-accounting-reminder-v1",
      "pot-1",
    );
    await service.deleteAllFofoChatReservation("pot-1");
    expect(reservations.deleteByPotFkAndType).toHaveBeenCalled();
    expect(reservations.deleteByPotFk).toHaveBeenCalled();
    expect(cancelled.mock.calls).toEqual([
      [{ potPk: "pot-1", type: "popo-accounting-reminder-v1" }],
      [{ potPk: "pot-1" }],
    ]);
  });

  describe("due reservations", () => {
    async function due(type: string, pot = makePot(), overrides: object = {}) {
      const ctx = setup();
      const reservation = {
        pk: "r",
        potFk: "pot-1",
        fofoChatMsgType: type,
        sendAfter: new Date(Date.now() - 1_000),
        formatArguments: {},
      };
      ctx.reservations.findByPk.mockResolvedValue(reservation);
      ctx.reservations.findByPkForUpdate.mockResolvedValue(reservation);
      ctx.rooms.lockByPk.mockResolvedValue({
        isArchived: false,
        isDeleted: false,
      });
      ctx.events.findByIdWithoutChat.mockResolvedValue(pot);
      ctx.routes.findByPk.mockResolvedValue({ delayCheckEnabled: true });
      ctx.pots.archivePotInTransaction.mockResolvedValue({
        id: 2,
        timestamp: new Date(),
        eventType: "archive_v1",
        toDto: () => ({}),
      });
      ctx.messages.findAll.mockResolvedValue([
        { type, message: "hello", actionBtns: [], enabled: true, ...overrides },
      ]);
      await ctx.service.onModuleInit();
      const run = () => ctx.service.processReservedFofoChatReservation("r");
      const sentEvents = () =>
        ctx.deliveries.insert.mock.calls[0]?.[0].events.map(
          (event: { event_type: string }) => event.event_type,
        );
      return { ...ctx, reservation, run, sentEvents };
    }

    const departed = () => makePot({ departureTime: addHours(new Date(), 1) });

    it.each([
      ["popo-departure-confirm-request-v1", makePot()],
      ["popo-reminder-taxi-call-v1", departed()],
      ["popo-accounting-reminder-v1", makePot()],
      ["fofo-delay-check-request-v1", departed()],
    ])("sends %s", async (type, pot) => {
      const { run, sentEvents, reservations } = await due(type, pot);
      await run();
      expect(sentEvents()).toEqual(["popo_chat_v1"]);
      expect(reservations.deleteByPk).toHaveBeenCalledWith(
        "r",
        expect.anything(),
      );
    });

    it.each([
      [
        "a confirmed departure",
        "popo-departure-confirm-request-v1",
        departed(),
      ],
      [
        "a confirmed departure before auto archive",
        "popo-auto-archive-no-departure-confirm-v1",
        departed(),
      ],
      [
        "a requested accounting",
        "popo-accounting-reminder-v1",
        makePot({ accountingRequestUserId: "host" }),
      ],
      ["a delay check without departure", "fofo-delay-check-request-v1"],
      [
        "a delay check after departure",
        "fofo-delay-check-request-v1",
        makePot({ departureTime: new Date(0) }),
      ],
      ["an unknown type", "unknown"],
      [
        "an archived pot",
        "popo-auto-archive-v1",
        makePot({ isArchived: true }),
      ],
      ["a missing pot", "popo-auto-archive-v1", makePot({ pk: "" })],
    ])("drops the reservation for %s", async (_, type, pot = makePot()) => {
      const { run, reservations, deliveries, pots } = await due(type, pot);
      await run();
      expect(reservations.deleteByPk).toHaveBeenCalled();
      expect(deliveries.insert).not.toHaveBeenCalled();
      expect(pots.archivePotInTransaction).not.toHaveBeenCalled();
    });

    it("drops a delay check once the route turned it off", async () => {
      const { run, routes, deliveries } = await due(
        "fofo-delay-check-request-v1",
        departed(),
      );
      routes.findByPk.mockResolvedValue(null);
      await run();
      expect(deliveries.insert).not.toHaveBeenCalled();
    });

    it.each([
      ["missing", null],
      ["archived", { isArchived: true }],
      ["deleted", { isDeleted: true }],
    ])("drops the reservation of a %s room", async (_, room) => {
      const { run, rooms, reservations, deliveries } = await due(
        "popo-auto-archive-v1",
      );
      rooms.lockByPk.mockResolvedValue(room);
      await run();
      expect(reservations.deleteByPk).toHaveBeenCalled();
      expect(deliveries.insert).not.toHaveBeenCalled();
    });

    it("leaves a reservation that is gone or not due yet", async () => {
      const { run, reservations, reservation } = await due(
        "popo-auto-archive-v1",
      );
      reservations.findByPkForUpdate.mockResolvedValue({
        ...reservation,
        sendAfter: addHours(new Date(), 1),
      });
      await run();
      reservations.findByPkForUpdate.mockResolvedValue(null);
      await run();
      reservations.findByPk.mockResolvedValue(null);
      await run();
      expect(reservations.deleteByPk).not.toHaveBeenCalled();
    });

    it("drops a message whose template is disabled", async () => {
      const { run, deliveries, reservations } = await due(
        "popo-accounting-reminder-v1",
        makePot(),
        { enabled: false },
      );
      await run();
      expect(reservations.deleteByPk).toHaveBeenCalled();
      expect(deliveries.insert).not.toHaveBeenCalled();
    });

    it.each([
      [true, ["popo_chat_v1", "archive_v1"]],
      [false, ["archive_v1"]],
    ])(
      "archives the pot with the message enabled=%s",
      async (enabled, expected) => {
        const { run, sentEvents } = await due(
          "popo-auto-archive-v1",
          makePot(),
          { enabled },
        );
        await run();
        expect(sentEvents()).toEqual(expected);
      },
    );

    it("fails without a template, keeping the reservation", async () => {
      const { run, messages, service, reservations } = await due(
        "popo-auto-archive-v1",
      );
      messages.findAll.mockResolvedValue([]);
      await service.reloadFofoChatMsgs();
      await expect(run()).rejects.toThrow("template not found");
      expect(reservations.deleteByPk).not.toHaveBeenCalled();
    });

    it("counts the minutes left when the reminder is sent", async () => {
      const { run, deliveries } = await due(
        "popo-reminder-taxi-call-v1",
        makePot({ departureTime: addMinutes(new Date(), 10) }),
        { message: "{remainDepartureTime}" },
      );
      await run();
      const [event] = deliveries.insert.mock.calls[0][0].events;
      expect(event.data.content).toBe("10");
    });
  });

  describe("delivery", () => {
    const chat = (popo_chat_type = "popo-accounting-reminder-v1") => ({
      id: 1,
      event_type: "popo_chat_v1",
      data: { popo_chat_type },
    });
    const archive = { id: 2, event_type: "archive_v1", data: {} };
    const delayChat = chat("fofo-delay-check-request-v1");

    function deliver(overrides: object = {}, pot = makePot()) {
      const ctx = setup();
      ctx.deliveries.findReady.mockResolvedValue([{ pk: "d" }]);
      ctx.deliveries.claim.mockResolvedValue({
        potFk: "pot-1",
        potName: "n",
        userPks: ["host", "left"],
        events: [chat()],
        progress: {},
        leaseToken: "lease",
        expiresAt: null,
        ...overrides,
      });
      ctx.events.findByIdWithoutChat.mockResolvedValue(pot);
      ctx.routes.findByPk.mockResolvedValue({ delayCheckEnabled: true });
      const recipients = async () => {
        await ctx.service.processPendingDeliveries();
        return ctx.broadcasting.broadcastReservedPotEvent.mock.calls[0]?.[1];
      };
      return { ...ctx, recipients };
    }

    it("skips members who left", async () => {
      await expect(deliver().recipients()).resolves.toEqual(["host"]);
    });

    it("tells the original members about the archive", async () => {
      const { recipients } = deliver(
        { events: [archive] },
        makePot({ isArchived: true }),
      );
      await expect(recipients()).resolves.toEqual(["host", "left"]);
    });

    it.each([
      ["missing", makePot({ pk: "" })],
      ["deleted", makePot({ isDeleted: true })],
      ["archived", makePot({ isArchived: true })],
    ])("sends to nobody for a %s pot", async (_, pot) => {
      await expect(deliver({}, pot).recipients()).resolves.toEqual([]);
    });

    it.each([
      ["before departure", addHours(new Date(), 1), ["host"]],
      ["after departure", new Date(0), []],
      ["without a departure", null, []],
    ])("handles an old delay check %s", async (_, departureTime, expected) => {
      const { recipients } = deliver(
        { events: [delayChat] },
        makePot({ departureTime }),
      );
      await expect(recipients()).resolves.toEqual(expected);
    });

    it("stops a delay check once the route turned it off", async () => {
      const { recipients, routes, deliveries } = deliver({
        events: [delayChat],
      });
      routes.findByPk.mockResolvedValue({ delayCheckEnabled: false });
      await expect(recipients()).resolves.toBeUndefined();
      expect(deliveries.finishAttempt).toHaveBeenCalledWith("d", "lease");
    });

    it("retries at the earliest time asked for", async () => {
      const { recipients, broadcasting, deliveries } = deliver({
        events: [chat(), archive, { ...archive, id: 3 }],
      });
      const soon = addMinutes(new Date(), 1);
      broadcasting.broadcastReservedPotEvent
        .mockResolvedValueOnce(addHours(new Date(), 1))
        .mockResolvedValueOnce(soon)
        .mockImplementationOnce(async (...args: unknown[]) => {
          await (args[4] as () => Promise<void>)();
          return addHours(new Date(), 2);
        });
      await recipients();
      expect(deliveries.saveProgress).toHaveBeenCalled();
      expect(deliveries.finishAttempt).toHaveBeenCalledWith("d", "lease", soon);
    });

    it("retries in a minute after a failure", async () => {
      const { recipients, broadcasting, deliveries } = deliver();
      broadcasting.broadcastReservedPotEvent.mockRejectedValue(new Error("x"));
      await recipients();
      expect(deliveries.finishAttempt).toHaveBeenCalledWith(
        "d",
        "lease",
        new Date(Date.now() + 60_000),
      );
    });
  });
});
