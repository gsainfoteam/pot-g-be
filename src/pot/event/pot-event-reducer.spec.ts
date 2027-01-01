import { addHours, addMinutes, addWeeks, subHours, subMinutes } from "date-fns";
import { Pot } from "@src/pot/model/pot";
import { PotEvent, PotEventFactory } from "./pot-event";
import { PotEventReducer } from "./pot-event-reducer";
import { PotAccountingConfirmEventV1 } from "./v1/pot-accounting-confirm-event";
import { PotAccountingRequestEventV1 } from "./v1/pot-accounting-request-event";
import { PotArchiveEventV1 } from "./v1/pot-archive-event";
import { PotChatEventV1 } from "./v1/pot-chat-event";
import { PotCreateEventV1 } from "./v1/pot-create-event";
import { PotDepartureConfirmEventV1 } from "./v1/pot-departure-confirm-event";
import { PotUserInEventV1 } from "./v1/pot-user-in-event";
import { PotUserKickEventV1 } from "./v1/pot-user-kick-event";
import { PotUserLeaveEventV1 } from "./v1/pot-user-leave-event";
import { makePot } from "../../../test/support/pot";

const now = () => new Date();
const departed = () => ({ departureTime: subHours(now(), 1) });

const create = (overrides: object = {}) =>
  PotCreateEventV1.generatePotCreateEvent("pot-1", now(), {
    potRoomPk: "pot-1",
    name: "송정1234",
    createUserId: "host",
    routePk: "route-1",
    maxCapacity: 4,
    departureAvailableStartTime: addHours(now(), 1),
    departureAvailableEndTime: addHours(now(), 2),
    createAt: now(),
    updateAt: now(),
    ...overrides,
  });
const userIn = (userPk: string) =>
  PotUserInEventV1.generatePotUserInEvent("pot-1", now(), {
    potRoomPk: "pot-1",
    userPk,
  });
const leave = (userPk: string) =>
  PotUserLeaveEventV1.generatePotUserLeaveEvent("pot-1", now(), {
    potRoomPk: "pot-1",
    userPk,
  });
const kick = (userPk: string, kickedUserPk: string) =>
  PotUserKickEventV1.generatePotUserKickEvent("pot-1", now(), {
    potRoomPk: "pot-1",
    userPk,
    kickedUserPk,
  });
const departure = (userPk: string, departureTime: Date) =>
  PotDepartureConfirmEventV1.generatePotDepartureConfirmEvent("pot-1", now(), {
    potRoomPk: "pot-1",
    userPk,
    departureTime,
  });
const archive = () =>
  PotArchiveEventV1.generatePotArchiveEvent("pot-1", now(), {
    potRoomPk: "pot-1",
  });
const chat = (userPk: string) =>
  PotChatEventV1.generatePotChatEvent("pot-1", now(), {
    potRoomPk: "pot-1",
    userPk,
    message: "hi",
    timestamp: now(),
  });
const request = (userPk: string, senderUserId: string[]) =>
  PotAccountingRequestEventV1.generatePotAccountingRequestEvent(
    "pot-1",
    now(),
    {
      userPk,
      potRoomPk: "pot-1",
      total_cost: 12000,
      cost_per_user: 6000,
      senderUserId,
      bankPk: "bank-1",
      bankName: "국민",
      bankAccount: "123456",
    },
  );
const confirm = (results: { userPk: string; accountingDone: boolean }[]) =>
  PotAccountingConfirmEventV1.generatePotAccountingConfirmEvent(
    "pot-1",
    now(),
    { potRoomPk: "pot-1", results },
  );

const apply = (pot: Pot, event: PotEvent<any, any>) =>
  PotEventReducer.reduce(pot, event, true);

describe("PotEventReducer", () => {
  it("rebuilds a pot from its events", () => {
    const pot = PotEventReducer.reduceFromInitial(
      [create(), userIn("guest"), chat("guest"), leave("host")],
      true,
    );
    expect(pot).toMatchObject({
      pk: "pot-1",
      hostUserPk: "guest",
      joinedUserPks: ["guest"],
      loggedUserPks: ["host", "guest"],
      departureTime: null,
      isArchived: false,
    });
    expect(pot.chatHistory).toHaveLength(1);
  });

  it("applies events without validation when asked to", () => {
    const pot = PotEventReducer.reduceAll(makePot({ isArchived: true }), [
      userIn("late"),
    ]);
    expect(pot.joinedUserPks).toContain("late");
  });

  it.each([
    [
      "start in the past",
      { departureAvailableStartTime: subMinutes(now(), 5) },
      "DepartureAvailableBeforeNow",
    ],
    [
      "start after end",
      { departureAvailableStartTime: addHours(now(), 3) },
      "InvalidDepartureAvailableTime",
    ],
    [
      "window over 24h",
      { departureAvailableEndTime: addHours(now(), 26) },
      "InvalidDepartureAvailableTime",
    ],
    [
      "more than two weeks ahead",
      {
        departureAvailableStartTime: addWeeks(now(), 3),
        departureAvailableEndTime: addMinutes(addWeeks(now(), 3), 30),
      },
      "TooFarDepartureAvailableTime",
    ],
    ["capacity 1", { maxCapacity: 1 }, "InvalidCapacity"],
    ["capacity 5", { maxCapacity: 5 }, "InvalidCapacity"],
  ])("rejects creating a pot with %s", (_, overrides, result) => {
    expect(() =>
      PotEventReducer.reduceFromInitial([create(overrides)], true),
    ).toThrow(result);
  });

  it.each([
    [
      "join a closed pot",
      { isArchived: true },
      userIn("x"),
      "PotAlreadyClosed",
    ],
    ["join a full pot", { maxCapacity: 2 }, userIn("x"), "PotFull"],
    [
      "join after departure is set",
      departed(),
      userIn("x"),
      "AfterDepartureConfirmed",
    ],
    ["leave without being in", {}, leave("x"), "UserNotInPot"],
    [
      "leave after departure before accounting",
      departed(),
      leave("guest"),
      "AfterDepartureConfirmed",
    ],
    [
      "leave while still owing",
      {
        ...departed(),
        accountingRequestUserId: "host",
        accountingRequestedUserPks: ["guest"],
      },
      leave("guest"),
      "NotYetPaymentConfirmed",
    ],
    [
      "leave as requester while a member still owes",
      {
        ...departed(),
        accountingRequestUserId: "host",
        accountingRequestedUserPks: ["guest"],
      },
      leave("host"),
      "NotYetPaymentCompleted",
    ],
    ["kick as a non-host", {}, kick("guest", "host"), "NotAHost"],
    ["kick oneself", {}, kick("host", "host"), "CannotKickSelf"],
    ["kick a stranger", {}, kick("host", "x"), "UserNotInPot"],
    [
      "kick after departure is set",
      departed(),
      kick("host", "guest"),
      "AfterDepartureConfirmed",
    ],
    [
      "confirm departure as a non-host",
      {},
      departure("guest", addHours(now(), 2)),
      "NotAHost",
    ],
    [
      "confirm departure twice",
      departed(),
      departure("host", addHours(now(), 2)),
      "AfterDepartureConfirmed",
    ],
    [
      "confirm a past departure",
      {},
      departure("host", subHours(now(), 1)),
      "BeforeNow",
    ],
    [
      "confirm outside the window",
      {},
      departure("host", addHours(now(), 10)),
      "NotInAvailableTimeRange",
    ],
    ["archive twice", { isArchived: true }, archive(), "PotAlreadyClosed"],
    ["chat without being in", {}, chat("x"), "UserNotInPot"],
    [
      "request accounting before departure",
      {},
      request("host", ["guest"]),
      "Departure time is not set",
    ],
    [
      "request accounting within 10 minutes of departure",
      { departureTime: subMinutes(now(), 5) },
      request("host", ["guest"]),
      "BeforeDeparture",
    ],
    [
      "request accounting from a stranger",
      departed(),
      request("host", ["x"]),
      "All sender users must be in the pot",
    ],
    [
      "confirm accounting before a request",
      departed(),
      confirm([]),
      "NotYetRequested",
    ],
  ] as [string, Partial<Pot>, PotEvent<any, any>, string][])(
    "refuses to %s",
    (_, overrides, event, result) => {
      expect(() => apply(makePot(overrides), event)).toThrow(result);
    },
  );

  it("hands the host role to the next member and reports it", () => {
    const event = leave("host");
    const pot = apply(makePot(), event);
    expect(pot.hostUserPk).toBe("guest");
    expect(event.toDto()).toEqual({
      user_pk: "host",
      host_changed_to: "guest",
    });
  });

  it("removes a kicked member and sets the departure time", () => {
    const pot = apply(makePot(), kick("host", "guest"));
    expect(pot.joinedUserPks).toEqual(["host"]);

    const time = addHours(now(), 2);
    apply(pot, departure("host", time));
    expect(pot.departureTime).toEqual(time);
  });

  it("tracks who has paid through request and confirm", () => {
    const pot = makePot({
      ...departed(),
      joinedUserPks: ["host", "a", "b"],
    });
    apply(pot, request("host", ["a", "b"]));
    expect(pot).toMatchObject({
      accountingRequestUserId: "host",
      totalCost: 12000,
      costPerUser: 6000,
      bankAccount: "123456",
    });

    apply(
      pot,
      confirm([
        { userPk: "a", accountingDone: true },
        { userPk: "stranger", accountingDone: true },
      ]),
    );
    expect(pot.accountingRequestedUserPks).toEqual(["b"]);
    expect(pot.accountingConfirmedUserPks).toEqual(["a"]);

    // A confirmation can be taken back.
    apply(pot, confirm([{ userPk: "a", accountingDone: false }]));
    expect(pot.accountingRequestedUserPks).toEqual(["b", "a"]);
    expect(pot.accountingConfirmedUserPks).toEqual([]);
  });

  it.each([
    create(),
    userIn("a"),
    leave("a"),
    kick("a", "b"),
    departure("a", now()),
    archive(),
    chat("a"),
    request("a", ["b"]),
    confirm([]),
  ])("round-trips $eventType through the database row", (event) => {
    const row = { ...PotEventFactory.toEntity(event), id: 7 };
    const restored = PotEventFactory.toModel(row as never);
    expect(restored.eventType).toBe(event.eventType);
    expect(restored.id).toBe(7);
    expect(restored.toDto()).toEqual(event.toDto());
  });
});
