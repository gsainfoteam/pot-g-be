import { createE2eApp, E2eContext, E2eUser, waitFor } from "./support/app";
import {
  createPot,
  departPot,
  readTogether,
  UNKNOWN,
} from "./support/fixtures";
import { fofoChatReservation } from "@drizzle-schema/fofo-chat-reservation";
import { userBank } from "@drizzle-schema/user-bank";
import { eq } from "drizzle-orm";
import { DatabaseService } from "@src/database/database.service";
import { PotEventRepository } from "@src/database/repository/pot-event.repository";

describe("accounting edge cases", () => {
  let ctx: E2eContext;
  let bankPk: string;
  let a: E2eUser;
  let b: E2eUser;
  let c: E2eUser;

  const post = (user: E2eUser, path: string, body: object, status = 201) =>
    ctx.call("post", `/api/v1/${path}`, status, user.token, body);
  const request = (requested: E2eUser[], overrides: object = {}) => ({
    total_cost: 5000 * (requested.length + 1),
    cost_per_user: 5000,
    requested_user: requested.map((u) => u.id),
    account_info: { use_exist_info: false, bank_pk: bankPk, account: "12345" },
    ...overrides,
  });
  const departed = async (guests: E2eUser[] = [b, c]) => {
    const id = await createPot(ctx, a, guests);
    await departPot(ctx, a, id);
    return id;
  };

  beforeAll(async () => {
    ctx = await createE2eApp();
    await ctx.reset();
    a = await ctx.login("a");
    b = await ctx.login("b");
    c = await ctx.login("c");
    bankPk = (await ctx.call("get", "/api/v1/accounting/bank", 200, a.token))[0]
      .id;
  });

  afterEach(() => {
    jest.useRealTimers();
    jest.restoreAllMocks();
  });

  afterAll(() => ctx.close());

  it.each([
    ["1234", 400],
    ["12345", 201],
    ["1".repeat(20), 201],
    ["1".repeat(21), 400],
    ["12-345", 400],
    ["", 400],
  ])("validates the account number %p", async (account, status) => {
    await post(a, "accounting/me", { bank_pk: bankPk, account }, status);
  });

  it("refuses an unknown bank", async () => {
    await post(a, "accounting/me", { bank_pk: UNKNOWN, account: "12345" }, 400);
  });

  it("rejects bad amounts and repeated or early requests", async () => {
    const id = await departed();
    const path = `accounting/pot/${id}/request`;
    const result = async (overrides: object) =>
      (await post(a, path, request([b], overrides))).result;

    expect(await result({ total_cost: -1, cost_per_user: -1 })).toBe(
      "CostCannotBeNegative",
    );
    expect(await result({ cost_per_user: 9999 })).toBe("CostPerUserMismatch");
    expect(
      (await post(a, `accounting/pot/${id}/confirm`, confirm([b]))).result,
    ).toBe("NotYetRequested");
    expect(await result({})).toBe("OK");
    expect(await result({})).toBe("AlreadyRequested");
  });

  const confirm = (users: E2eUser[]) => ({
    accounting_results: users.map((u) => ({
      user_pk: u.id,
      accounting_done: true,
    })),
  });

  it("tracks partial payment and blocks leaving and withdrawal until paid", async () => {
    const id = await departed();
    await post(a, `accounting/pot/${id}/request`, request([b, c]));
    await post(a, `accounting/pot/${id}/confirm`, confirm([b]));

    expect((await post(c, `pot/${id}/out`, {})).result).toBe(
      "NotYetPaymentConfirmed",
    );
    expect((await post(c, "user/withdraw", {})).result).toBe(
      "NotYetPaymentConfirmed",
    );
    expect((await post(a, "user/withdraw", {})).result).toBe(
      "NotYetPaymentCompleted",
    );
    expect((await post(b, `pot/${id}/out`, {})).result).toBe("OK");
    expect((await post(a, `pot/${id}/out`, {})).result).toBe(
      "NotYetPaymentCompleted",
    );

    await post(a, `accounting/pot/${id}/confirm`, confirm([c]));
    expect((await post(a, `pot/${id}/out`, {})).result).toBe("OK");
  });

  it("ignores a confirmation for someone who was not asked to pay", async () => {
    const id = await departed([b]);
    await post(a, `accounting/pot/${id}/request`, request([b]));

    await post(a, `accounting/pot/${id}/confirm`, confirm([c]));

    const info = await ctx.call("get", `/api/v1/pot/${id}/info`, 200, a.token);
    expect(info.accounting_info.accounting_results).toEqual([
      { user_pk: b.id, accounting_done: false },
    ]);
  });

  const savedAccounts = (user: E2eUser) =>
    ctx.app
      .get(DatabaseService)
      .db.select({ bankFk: userBank.bankFk, account: userBank.account })
      .from(userBank)
      .where(eq(userBank.userFk, user.id));

  it.each([
    ["the same bank", 0],
    ["another bank", 1],
  ])("replaces the saved account when a request saves %s", async (_, index) => {
    const banks = await ctx.call(
      "get",
      "/api/v1/accounting/bank",
      200,
      a.token,
    );
    await post(a, "accounting/me", { bank_pk: bankPk, account: "11111" });
    const id = await departed([b]);

    const res = await post(
      a,
      `accounting/pot/${id}/request`,
      request([b], {
        account_info: {
          use_exist_info: false,
          need_set: true,
          bank_pk: banks[index].id,
          account: "22222",
        },
      }),
    );

    expect(res.result).toBe("OK");
    expect(await savedAccounts(a)).toEqual([
      { bankFk: banks[index].id, account: "22222" },
    ]);
  });

  it("collapses accounts already duplicated into the newly saved one", async () => {
    const banks = await ctx.call(
      "get",
      "/api/v1/accounting/bank",
      200,
      a.token,
    );
    await post(c, "accounting/me", { bank_pk: banks[0].id, account: "11111" });
    await ctx.app
      .get(DatabaseService)
      .db.insert(userBank)
      .values({ userFk: c.id, bankFk: banks[1].id, account: "22222" });

    await post(c, "accounting/me", { bank_pk: banks[1].id, account: "33333" });

    expect(await savedAccounts(c)).toEqual([
      { bankFk: banks[1].id, account: "33333" },
    ]);
  });

  it("rejects an accounting request with missing fields", async () => {
    const id = await departed([b]);
    await post(a, `accounting/pot/${id}/request`, {}, 400);
  });

  it("uses the saved account when the app sends explicit nulls", async () => {
    await post(a, "accounting/me", { bank_pk: bankPk, account: "12345" });
    const id = await departed([b]);
    const result = await post(
      a,
      `accounting/pot/${id}/request`,
      request([b], {
        account_info: {
          use_exist_info: true,
          bank_pk: null,
          account: null,
          need_set: null,
        },
      }),
    );
    expect(result.result).toBe("OK");
  });

  it("accepts only one of three concurrent accounting requests", async () => {
    const id = await departed([b, c]);
    const repository = ctx.app.get(PotEventRepository);
    readTogether(repository, "findByIdWithoutChat", 3);

    const results = await Promise.all(
      [
        [a, b],
        [b, c],
        [c, a],
      ].map(([who, target]) =>
        post(who, `accounting/pot/${id}/request`, request([target])),
      ),
    );

    expect(results.map((r) => r.result).sort()).toEqual([
      "AlreadyRequested",
      "AlreadyRequested",
      "OK",
    ]);
  });

  it("schedules auto-archive when two concurrent confirmations pay the remaining balance", async () => {
    const id = await departed();
    expect(
      (await post(a, `accounting/pot/${id}/request`, request([b, c]))).result,
    ).toBe("OK");
    readTogether(ctx.app.get(PotEventRepository), "findByIdWithoutChat", 2);
    const responses = await Promise.all(
      [b, c].map((payer) =>
        post(a, `accounting/pot/${id}/confirm`, {
          accounting_results: [{ user_pk: payer.id, accounting_done: true }],
        }),
      ),
    );
    expect(responses.map((response) => response.result)).toEqual(["OK", "OK"]);
    const reservations = await waitFor(
      () =>
        ctx.db
          .select()
          .from(fofoChatReservation)
          .where(eq(fofoChatReservation.potFk, id)),
      (rows) =>
        rows.some((row) => row.fofoChatMsgType === "popo-auto-archive-v1"),
    );
    expect(
      reservations.filter(
        (row) => row.fofoChatMsgType === "popo-auto-archive-v1",
      ),
    ).toHaveLength(1);
  });

  // 아래는 알려진 버그를 지금 동작 그대로 고정. 고치면 실패하므로 그때 바꿈
  it("known bug: lets the requester ask themselves to pay", async () => {
    const id = await departed([b]);

    const res = await post(a, `accounting/pot/${id}/request`, request([a]));

    expect(res.result).toBe("OK");
  });

  it("known bug: answers 500 before departure confirmation or for a nonmember target", async () => {
    const early = await createPot(ctx, a, [b]);
    await post(a, `accounting/pot/${early}/request`, request([b]), 500);

    const id = await departed([b]);
    await post(a, `accounting/pot/${id}/request`, request([c]), 500);
  });
});
