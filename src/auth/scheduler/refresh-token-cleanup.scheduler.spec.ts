import { Logger } from "@nestjs/common";
import { mock, mockDatabase } from "../../../test/support/mock";
import { RefreshTokenCleanupScheduler } from "./refresh-token-cleanup.scheduler";

describe("RefreshTokenCleanupScheduler", () => {
  afterEach(() => jest.restoreAllMocks());

  it("deletes expired tokens and swallows failures", async () => {
    const error = jest
      .spyOn(Logger.prototype, "error")
      .mockImplementation(() => undefined);
    const tokens = mock<any>();
    const { dbService, tx } = mockDatabase();
    const scheduler = new RefreshTokenCleanupScheduler(tokens, dbService);

    await scheduler.handleCron();
    expect(tokens.deleteExpiredTokens).toHaveBeenCalledWith(tx);

    tokens.deleteExpiredTokens.mockRejectedValue(new Error("db"));
    await expect(scheduler.handleCron()).resolves.toBeUndefined();
    expect(error).toHaveBeenCalled();
  });
});
