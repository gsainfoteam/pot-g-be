import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  NotFoundException,
} from "@nestjs/common";
import { AdminAccountRole } from "@src/admin-database/entity/admin-account.entity";
import { mock, mockDatabase } from "../../test/support/mock";
import { AdminAccountService } from "./admin-account.service";

describe("AdminAccountService", () => {
  const me = { email: "me@gm.gist.ac.kr" } as never;
  const account = {
    pk: "1",
    email: "a@gm.gist.ac.kr",
    role: AdminAccountRole.admin,
  };

  function setup(target: object | null = account) {
    const { dbService } = mockDatabase();
    const repository = mock<any>();
    repository.findByPk.mockResolvedValue(target);
    repository.insert.mockImplementation(async (row: object) => row);
    repository.update.mockImplementation(async (row: object) => row);
    repository.deleteAdminByPk.mockResolvedValue(true);
    const service = new AdminAccountService(dbService, repository);
    return { service, repository };
  }

  it("lists accounts", async () => {
    const { service, repository } = setup();
    repository.findAll.mockResolvedValue([account]);
    await expect(service.list()).resolves.toEqual([
      expect.objectContaining({ pk: "1", email: account.email }),
    ]);
  });

  it("registers a normalized GIST email as admin", async () => {
    const { service } = setup();
    await expect(
      service.create({ email: " New@gm.gist.ac.kr " }),
    ).resolves.toMatchObject({
      email: "new@gm.gist.ac.kr",
      role: AdminAccountRole.admin,
    });
  });

  it("rejects other domains and duplicates", async () => {
    const { service, repository } = setup();
    await expect(
      service.create({ email: "a@gmail.com" }),
    ).rejects.toBeInstanceOf(BadRequestException);
    repository.findByEmail.mockResolvedValue(account);
    await expect(
      service.create({ email: account.email }),
    ).rejects.toBeInstanceOf(ConflictException);
    expect(repository.insert).not.toHaveBeenCalled();
  });

  it("removes another admin", async () => {
    const { service, repository } = setup();
    await service.remove("1", me);
    expect(repository.deleteAdminByPk).toHaveBeenCalledWith(
      "1",
      expect.anything(),
    );
  });

  it.each([
    ["a missing account", null, NotFoundException],
    ["yourself", { ...account, email: "ME@gm.gist.ac.kr" }, ForbiddenException],
    [
      "a superadmin",
      { ...account, role: AdminAccountRole.superadmin },
      ForbiddenException,
    ],
  ])("does not remove %s", async (_, target, error) => {
    const { service, repository } = setup(target);
    await expect(service.remove("1", me)).rejects.toBeInstanceOf(error);
    expect(repository.deleteAdminByPk).not.toHaveBeenCalled();
  });

  it("refuses a removal the database rejects", async () => {
    const { service, repository } = setup();
    repository.deleteAdminByPk.mockResolvedValue(false);
    await expect(service.remove("1", me)).rejects.toBeInstanceOf(
      ForbiddenException,
    );
  });

  it("changes someone else's role only", async () => {
    const role = AdminAccountRole.superadmin;
    await expect(
      setup().service.updateRole("1", { role }, me),
    ).resolves.toMatchObject({ role });
    await expect(
      setup(null).service.updateRole("1", { role }, me),
    ).rejects.toBeInstanceOf(NotFoundException);
    await expect(
      setup({ ...account, email: "me@gm.gist.ac.kr" }).service.updateRole(
        "1",
        { role },
        me,
      ),
    ).rejects.toBeInstanceOf(ForbiddenException);
  });
});
