import { ForbiddenException, UnauthorizedException } from "@nestjs/common";
import { AdminAccountRole } from "@src/admin-database/entity/admin-account.entity";
import { mock } from "../../test/support/mock";
import { ManagerGuard } from "./guard/manager.guard";
import { SuperAdminGuard } from "./guard/super-admin.guard";
import { UserGuard } from "./guard/user.guard";
import { ManagerJwtStrategy } from "./strategy/manager-jwt.strategy";
import { UserJwtStrategy } from "./strategy/user-jwt.strategy";

describe.each([
  ["ManagerGuard", new ManagerGuard()],
  ["UserGuard", new UserGuard()],
])("%s", (_, guard) => {
  beforeEach(() => {
    jest.spyOn(console, "log").mockImplementation(() => undefined);
  });
  afterEach(() => jest.restoreAllMocks());

  it("passes the authenticated user through", () => {
    expect(guard.handleRequest(null, "me", null, null)).toBe("me");
  });

  it.each([
    ["TokenExpiredError", "Token expired"],
    ["JsonWebTokenError", "Invalid token"],
    ["NotBeforeError", "Token not active"],
    ["Other", "Authentication failed"],
  ])("explains %s", (name, message) => {
    expect(() => guard.handleRequest(null, null, { name }, null)).toThrow(
      new UnauthorizedException(message),
    );
  });
});

describe("SuperAdminGuard", () => {
  const context = (user: unknown) =>
    ({
      switchToHttp: () => ({ getRequest: () => ({ user }) }),
    }) as never;

  it("lets only superadmins through", () => {
    const guard = new SuperAdminGuard();
    expect(
      guard.canActivate(context({ role: AdminAccountRole.superadmin })),
    ).toBe(true);
    expect(() =>
      guard.canActivate(context({ role: AdminAccountRole.admin })),
    ).toThrow(ForbiddenException);
    expect(() => guard.canActivate(context(undefined))).toThrow(
      ForbiddenException,
    );
  });
});

describe("JWT strategies", () => {
  it("builds the user context from the payload", async () => {
    await expect(
      new UserJwtStrategy("key").validate({ userId: "u", devicePk: "d" }),
    ).resolves.toMatchObject({ userId: "u", devicePk: "d" });
  });

  it("uses the role stored now, not the one in the token", async () => {
    const accounts = mock<any>();
    accounts.findByEmail.mockResolvedValue({
      email: "a@gm.gist.ac.kr",
      role: AdminAccountRole.admin,
    });
    const strategy = new ManagerJwtStrategy("key", accounts);
    const payload = {
      email: " A@gm.gist.ac.kr",
      role: AdminAccountRole.superadmin,
    };
    await expect(strategy.validate(payload)).resolves.toMatchObject({
      role: AdminAccountRole.admin,
    });
    accounts.findByEmail.mockResolvedValue(null);
    await expect(strategy.validate(payload)).rejects.toBeInstanceOf(
      UnauthorizedException,
    );
  });
});
