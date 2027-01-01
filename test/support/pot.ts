import { addHours } from "date-fns";
import { Pot } from "@src/pot/model/pot";

/** An open pot hosted by "host" with one other member, leaving in 1-3 hours. */
export function makePot(overrides: Partial<Pot> = {}): Pot {
  const now = new Date();
  return Object.assign(new Pot(), {
    pk: "pot-1",
    name: "송정1234",
    hostUserPk: "host",
    joinedUserPks: ["host", "guest"],
    loggedUserPks: ["host", "guest"],
    routePk: "route-1",
    maxCapacity: 4,
    departureAvailableStartTime: addHours(now, 1),
    departureAvailableEndTime: addHours(now, 3),
    createAt: now,
    updateAt: now,
    isArchived: false,
    isDeleted: false,
    accountingRequestUserId: null,
    totalCost: null,
    costPerUser: null,
    ...overrides,
  });
}
