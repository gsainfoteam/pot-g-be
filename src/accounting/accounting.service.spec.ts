import {
  BadRequestException,
  InternalServerErrorException,
} from "@nestjs/common";
import { subHours } from "date-fns";
import { makePot } from "../../test/support/pot";
import { mock, mockDatabase, userContext } from "../../test/support/mock";
import { Pot } from "@src/pot/model/pot";
import { AccountingService } from "./accounting.service";

describe("AccountingService", () => {
  const ctx = userContext;
  const bank = {
    pk: "bank-1",
    bankShortName: "국민",
    bankFullName: "국민은행",
    isSecurities: false,
    logo: "logo",
  };
  const departedPot = (overrides: Partial<Pot> = {}) =>
    makePot({ departureTime: subHours(new Date(), 1), ...overrides });

  async function setup(pot: Pot | null = departedPot()) {
    const { dbService, transaction } = mockDatabase();
    const potService = mock<any>();
    potService.lockPot.mockResolvedValue(pot);
    const broadcasting = mock<any>();
    const fofo = mock<any>({
      getFofoChatMsgByType: jest.fn((type: string) => type),
    });
    const banks = mock<any>();
    banks.findAll.mockResolvedValue([bank]);
    const userBank = mock<any>();
    const potEvent = mock<any>();
    const service = new AccountingService(
      dbService,
      potService,
      broadcasting,
      fofo,
      banks,
      userBank,
      potEvent,
    );
    await service.onModuleInit();
    return {
      service,
      transaction,
      broadcasting,
      fofo,
      userBank,
      potEvent,
    };
  }

  const savedTypes = (potEvent: any) =>
    potEvent.saveEvent.mock.calls.map(([event]: any) => event.eventType);

  it("lists the cached banks", async () => {
    const { service } = await setup();
    await expect(service.getBanks()).resolves.toEqual([
      {
        id: "bank-1",
        is_securities: false,
        bank_full_name: "국민은행",
        logo: "logo",
      },
    ]);
  });

  describe("changeAccounting", () => {
    it.each([
      ["insert", null],
      ["update", { userFk: "host", bankFk: "old", account: "1" }],
    ])("chooses %s", async (method, existing) => {
      const { service, userBank } = await setup();
      userBank.findByUserPk.mockResolvedValue(existing);
      await expect(
        service.changeAccounting(
          { bank_pk: "bank-1", account: "123456" },
          ctx(),
        ),
      ).resolves.toEqual({
        is_set: true,
        bank_short_name: "국민",
        account: "123456",
      });
      expect(userBank[method]).toHaveBeenCalledWith(
        expect.objectContaining({ bankFk: "bank-1", account: "123456" }),
        expect.anything(),
      );
    });

    it.each([
      ["nope", "123456"],
      ["bank-1", "12-34"],
      ["bank-1", "1234"],
      ["bank-1", "1".repeat(21)],
    ])("rejects bank %s account %s", async (bank_pk, account) => {
      const { service, transaction } = await setup();
      await expect(
        service.changeAccounting({ bank_pk, account }, ctx()),
      ).rejects.toBeInstanceOf(BadRequestException);
      expect(transaction).not.toHaveBeenCalled();
    });
  });

  const request = (overrides: object = {}) =>
    ({
      total_cost: 12000,
      cost_per_user: 6000,
      requested_user: ["guest"],
      account_info: {
        use_exist_info: false,
        need_set: true,
        bank_pk: "bank-1",
        account: "123456",
      },
      ...overrides,
    }) as never;

  describe("requestAccounting", () => {
    it("records the request, stores the account and notifies", async () => {
      const { service, userBank, potEvent, fofo } = await setup();
      await expect(
        service.requestAccounting("pot-1", request(), ctx()),
      ).resolves.toEqual({ result: "OK" });
      expect(userBank.insert).toHaveBeenCalled();
      expect(savedTypes(potEvent)).toEqual(["accounting_request_v1"]);
      expect(fofo.asyncSendFofoChatMsgToPotRoom).toHaveBeenCalledWith(
        "popo-accounting-request-v1",
        null,
        expect.anything(),
        { totalNum: 1, totalCost: 12000, costPerUser: 6000 },
      );
      expect(fofo.asyncDeleteFofoChatReservation).toHaveBeenCalled();
    });

    it("overwrites the saved account instead of adding one", async () => {
      const { service, userBank } = await setup();
      userBank.findByUserPk.mockResolvedValue({
        userFk: "host",
        bankFk: "old",
        account: "999999",
      });
      await service.requestAccounting("pot-1", request(), ctx());
      expect(userBank.update).toHaveBeenCalledWith(
        expect.objectContaining({ bankFk: "bank-1", account: "123456" }),
        expect.anything(),
      );
      expect(userBank.insert).not.toHaveBeenCalled();
    });

    it("uses the saved account", async () => {
      const { service, userBank, potEvent } = await setup();
      userBank.findByUserPk.mockResolvedValue({
        bankFk: "bank-1",
        account: "999999",
      });
      await service.requestAccounting(
        "pot-1",
        request({ account_info: { use_exist_info: true, need_set: false } }),
        ctx(),
      );
      expect(potEvent.saveEvent.mock.calls[0][0].data.bankAccount).toBe(
        "999999",
      );
      expect(userBank.insert).not.toHaveBeenCalled();
    });

    it("confirms at once when there is nothing to collect", async () => {
      const { service, potEvent, fofo } = await setup();
      await service.requestAccounting(
        "pot-1",
        request({ total_cost: 0, cost_per_user: 0 }),
        ctx(),
      );
      expect(savedTypes(potEvent)).toEqual([
        "accounting_request_v1",
        "accounting_confirm_v1",
      ]);
      expect(fofo.asyncReserveFofoChatMsgFromAnchor).toHaveBeenCalled();
    });

    it.each([
      ["CostPerUserMismatch", { total_cost: 20000 }, departedPot()],
      [
        "CostCannotBeNegative",
        { total_cost: -2, cost_per_user: -1 },
        departedPot(),
      ],
      ["PotNotExist", {}, null],
      [
        "AlreadyRequested",
        {},
        departedPot({ accountingRequestUserId: "host" }),
      ],
      [
        "AccountInfoNotSet",
        { account_info: { use_exist_info: true } },
        departedPot(),
      ],
      ["BeforeDeparture", {}, makePot({ departureTime: new Date() })],
    ])("returns %s without writing", async (result, overrides, pot) => {
      const { service, potEvent } = await setup(pot);
      await expect(
        service.requestAccounting("pot-1", request(overrides), ctx()),
      ).resolves.toEqual({ result });
      expect(potEvent.saveEvent).not.toHaveBeenCalled();
    });

    it.each([
      { bank_pk: "nope", account: "123456" },
      { bank_pk: "bank-1", account: "abc" },
    ])("rejects account info %o", async (info) => {
      const { service } = await setup();
      await expect(
        service.requestAccounting(
          "pot-1",
          request({ account_info: info }),
          ctx(),
        ),
      ).rejects.toBeInstanceOf(BadRequestException);
    });

    it("fails if the saved bank no longer exists", async () => {
      const { service, userBank } = await setup();
      userBank.findByUserPk.mockResolvedValue({ bankFk: "gone" });
      await expect(
        service.requestAccounting(
          "pot-1",
          request({ account_info: { use_exist_info: true } }),
          ctx(),
        ),
      ).rejects.toBeInstanceOf(InternalServerErrorException);
    });
  });

  describe("confirmAccounting", () => {
    const req = {
      accounting_results: [{ user_pk: "guest", accounting_done: true }],
    };
    const requested = () =>
      departedPot({
        accountingRequestUserId: "host",
        accountingRequestedUserPks: ["guest"],
      });

    it("reserves the auto archive once everyone has paid", async () => {
      const { service, potEvent, fofo } = await setup(requested());
      await expect(
        service.confirmAccounting("pot-1", req, ctx()),
      ).resolves.toEqual({ result: "OK" });
      expect(savedTypes(potEvent)).toEqual(["accounting_confirm_v1"]);
      expect(fofo.asyncReserveFofoChatMsgFromAnchor).toHaveBeenCalledWith(
        "popo-auto-archive-v1",
        expect.any(Date),
        null,
        expect.anything(),
      );
    });

    it("waits while someone still owes", async () => {
      const { service, fofo } = await setup(requested());
      await service.confirmAccounting(
        "pot-1",
        { accounting_results: [] },
        ctx(),
      );
      expect(fofo.asyncReserveFofoChatMsgFromAnchor).not.toHaveBeenCalled();
    });

    it.each([
      ["PotNotExist", null, "host"],
      ["NotYetRequested", departedPot(), "host"],
      ["NotAccountingRequester", requested(), "guest"],
    ])("returns %s", async (result, pot, userId) => {
      const { service, potEvent } = await setup(pot);
      await expect(
        service.confirmAccounting("pot-1", req, ctx(userId)),
      ).resolves.toEqual({ result });
      expect(potEvent.saveEvent).not.toHaveBeenCalled();
    });
  });
});
