import { mock } from "../../test/support/mock";
import { KeyPairService } from "./key-pair.service";

describe("KeyPairService", () => {
  it("loads the stored pair once", async () => {
    const repository = mock<any>();
    repository.getKeyPair.mockResolvedValue({
      publicKey: "pub",
      privateKey: "priv",
    });
    const service = new KeyPairService(repository);
    await service.getKeyPair();
    await expect(service.getKeyPair()).resolves.toEqual({
      publicKey: "pub",
      privateKey: "priv",
    });
    expect(repository.getKeyPair).toHaveBeenCalledTimes(1);
    expect(repository.saveKeyPair).not.toHaveBeenCalled();
  });

  it("generates and stores a pair when there is none", async () => {
    const repository = mock<any>();
    const pair = await new KeyPairService(repository).getKeyPair();
    expect(pair.publicKey).toContain("BEGIN PUBLIC KEY");
    expect(repository.saveKeyPair).toHaveBeenCalledWith(
      pair.publicKey,
      pair.privateKey,
    );
  });
});
