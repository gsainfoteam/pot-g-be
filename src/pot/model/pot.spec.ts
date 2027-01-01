import { addHours, subHours } from "date-fns";
import { makePot } from "../../../test/support/pot";

describe("Pot.getStatus", () => {
  const departed = { departureTime: subHours(new Date(), 1) };
  const requested = {
    ...departed,
    accountingRequestUserId: "host",
    accountingRequestedUserPks: ["guest"],
  };

  it.each([
    ["archived", { isArchived: true }, "guest", "ARCHIVED"],
    ["no departure time", {}, "guest", "BEFORE_CONFIRMED"],
    [
      "future departure",
      { departureTime: addHours(new Date(), 1) },
      "guest",
      "CONFIRMED",
    ],
    ["departed, no request", departed, "guest", "CONFIRMED"],
    ["payer still owes", requested, "guest", "WAIT_ACCOUNTING"],
    ["requester still waiting", requested, "host", "WAIT_ACCOUNTING"],
    ["someone uninvolved", requested, "other", "ACCOUNTING_DONE"],
    [
      "everyone paid",
      { ...requested, accountingRequestedUserPks: [] },
      "host",
      "ACCOUNTING_DONE",
    ],
  ])("%s", (_, overrides, userPk, expected) => {
    expect(makePot(overrides).getStatus(userPk)).toBe(expected);
  });

  it("maps to a pot room row", () => {
    const pot = makePot({ departureTime: new Date() });
    expect(pot.toPotRoomEntity()).toMatchObject({
      pk: "pot-1",
      routeFk: "route-1",
      isDepartureConfirmed: true,
      startsAt: pot.departureAvailableStartTime,
      endsAt: pot.departureAvailableEndTime,
    });
  });
});
