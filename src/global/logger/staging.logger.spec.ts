import { Logger } from "@nestjs/common";
import { StagingLogger } from "./staging.logger";

describe("StagingLogger", () => {
  const original = process.env.APP_ENV;
  afterEach(() => {
    process.env.APP_ENV = original;
    jest.restoreAllMocks();
  });

  it.each([
    ["stg", 1],
    ["prod", 0],
  ])("logs debug messages in %s %i time(s)", (env, times) => {
    process.env.APP_ENV = env;
    const debug = jest
      .spyOn(Logger.prototype, "debug")
      .mockImplementation(() => undefined);
    new StagingLogger("t").debug("m");
    expect(debug).toHaveBeenCalledTimes(times);
  });

  it("never exposes a raw token", () => {
    expect(StagingLogger.tokenId("secret-token")).toMatch(/^[0-9a-f]{8}$/);
    expect(StagingLogger.tokenId("")).toBe("missing");
  });
});
