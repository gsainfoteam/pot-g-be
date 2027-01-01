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
    repository.findOne.mockResolvedValue(stored);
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
    "ios_min_version",
    "ios_latest_version",
    "aos_min_version",
    "aos_latest_version",
  ] as const)("changes only %s", async (field) => {
    const { service } = setup();
    const updated = await service.updateVersion({ [field]: "9" });
    await service.onModuleInit();
    expect(updated).toEqual({ ...service.getVersion(), [field]: "9" });
  });
});
