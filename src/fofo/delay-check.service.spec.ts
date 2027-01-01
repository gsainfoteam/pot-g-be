import { FofoChatMsgRepository } from "@src/database/repository/fofo-chat-msg.repository";
import { FofoChatReservationRepository } from "@src/database/repository/fofo-chat-reservation.repository";
import { RouteRepository } from "@src/database/repository/route.repository";
import { TxType } from "@src/global/types/tx.types";
import { Pot } from "@src/pot/model/pot";
import { DelayCheckService } from "./delay-check.service";

describe("DelayCheckService reservation", () => {
  const now = new Date("2026-11-20T15:00:00+09:00");
  const tx = {} as TxType;
  const find = jest.fn();
  const insert = jest.fn();
  const deleteByPotFkAndType = jest.fn();
  const findByPk = jest.fn();
  const service = new DelayCheckService(
    { findByType: find } as unknown as FofoChatMsgRepository,
    {
      insert,
      deleteByPotFkAndType,
    } as unknown as FofoChatReservationRepository,
    { findByPk } as unknown as RouteRepository,
  );

  beforeEach(() => {
    jest.clearAllMocks();
    jest.useFakeTimers({ now });
    find.mockResolvedValue({ enabled: true, offsetMinutes: -10 });
  });

  afterEach(() => jest.useRealTimers());

  it.each([
    ["songjeong", "광주송정역", 10, "15:20"],
    ["usquare", "광주(유•스퀘어)", 15, "15:15"],
  ])(
    "reserves the %s notice at the configured offset",
    async (routePk, stationName, minutesBeforeDeparture, sendTime) => {
      findByPk.mockResolvedValue({
        delayCheckEnabled: true,
        fromStop: { nameKor: stationName },
      });
      find.mockResolvedValue({
        enabled: true,
        offsetMinutes: -minutesBeforeDeparture,
      });
      const departure = new Date("2026-11-20T15:30:00+09:00");

      await service.reserveIfEligible(
        { pk: "pot", routePk } as Pot,
        departure,
        tx,
      );

      expect(findByPk).toHaveBeenCalledWith(routePk, tx);
      expect(deleteByPotFkAndType).toHaveBeenCalledWith(
        "pot",
        "fofo-delay-check-request-v1",
        tx,
      );
      expect(insert).toHaveBeenCalledWith(
        expect.objectContaining({
          potFk: "pot",
          fofoChatMsgType: "fofo-delay-check-request-v1",
          sendAfter: new Date(`2026-11-20T${sendTime}:00+09:00`),
          formatArguments: {
            stationName,
            departureTime: departure.toISOString(),
          },
        }),
        tx,
      );
    },
  );

  it("makes a late reservation ready immediately", async () => {
    findByPk.mockResolvedValue({
      delayCheckEnabled: true,
      fromStop: { nameKor: "광주송정역" },
    });
    await service.reserveIfEligible(
      { pk: "pot", routePk: "songjeong" } as Pot,
      new Date("2026-11-20T15:05:00+09:00"),
      tx,
    );
    expect(insert).toHaveBeenCalledWith(
      expect.objectContaining({ sendAfter: now }),
      tx,
    );
  });

  it.each([
    [true, false],
    [false, true],
    [false, false],
  ])(
    "skips when route enabled=%s and message enabled=%s",
    async (delayCheckEnabled, enabled) => {
      findByPk.mockResolvedValue({
        delayCheckEnabled,
        fromStop: { nameKor: "광주송정역" },
      });
      find.mockResolvedValue({ enabled, offsetMinutes: -10 });
      await service.reserveIfEligible(
        { pk: "pot", routePk: "songjeong" } as Pot,
        new Date("2026-11-20T15:30:00+09:00"),
        tx,
      );
      expect(find).toHaveBeenCalledTimes(delayCheckEnabled ? 1 : 0);
      expect(deleteByPotFkAndType).not.toHaveBeenCalled();
      expect(insert).not.toHaveBeenCalled();
    },
  );
});
