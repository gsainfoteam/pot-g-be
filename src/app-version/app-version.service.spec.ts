import { mock, mockDatabase } from "../../test/support/mock";
import { AppVersionService } from "./app-version.service";

describe("AppVersionService", () => {
  const stored = {
    iosMinVersion: "1",
    iosLatestVersion: "2",
    aosMinVersion: "3",
    aosLatestVersion: "4",
  };

  function setup() {
    const repository = mock<any>();
    repository.findOne.mockImplementation(async () => ({ ...stored }));
    repository.save.mockImplementation(async (row: object) => row);
    const service = new AppVersionService(mockDatabase().dbService, repository);
    return { service, repository };
  }

  it("serves the cached version", async () => {
    const { service, repository } = setup();
    await service.onModuleInit();
    expect(service.getVersion()).toEqual({
      ios_min_version: "1",
      ios_latest_version: "2",
      aos_min_version: "3",
      aos_latest_version: "4",
    });
    expect(repository.findOne).toHaveBeenCalledTimes(1);
  });

  it.each([
    ["ios_min_version", "iosMinVersion"],
    ["ios_latest_version", "iosLatestVersion"],
    ["aos_min_version", "aosMinVersion"],
    ["aos_latest_version", "aosLatestVersion"],
  ])("changes only %s", async (field, column) => {
    const { service, repository } = setup();
    const expected = {
      ios_min_version: "1",
      ios_latest_version: "2",
      aos_min_version: "3",
      aos_latest_version: "4",
      [field]: "9",
    };
    await expect(service.updateVersion({ [field]: "9" })).resolves.toEqual(
      expected,
    );
    expect(repository.save).toHaveBeenCalledWith(
      { ...stored, [column]: "9" },
      expect.anything(),
    );
    expect(service.getVersion()).toEqual(expected);
  });
});
