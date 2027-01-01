import { generateKeyPairSync } from "node:crypto";
import { ForbiddenException } from "@nestjs/common";
import { JwtService } from "@nestjs/jwt";
import { AdminAccountRole } from "@src/admin-database/entity/admin-account.entity";
import { mock } from "../../test/support/mock";
import { AdminAuditLogService } from "@src/admin-audit-log/admin-audit-log.service";
import { ManagerAuthService } from "./manager-auth.service";

describe("ManagerAuthService", () => {
  const keys = generateKeyPairSync("rsa", {
    modulusLength: 2048,
    publicKeyEncoding: { type: "spki", format: "pem" },
    privateKeyEncoding: { type: "pkcs8", format: "pem" },
  });
  const jwt = new JwtService();

  function setup(account: { role: AdminAccountRole } | null = null) {
    const keyPair = mock<any>();
    keyPair.getKeyPair.mockResolvedValue(keys);
    const idp = mock<any>();
    idp.exchangeAuthorizationCode.mockResolvedValue("idp-token");
    idp.validateAccessToken.mockResolvedValue({
      email: " Manager@gm.gist.ac.kr ",
    });
    const accounts = mock<any>();
    accounts.findByEmail.mockResolvedValue(account);
    const auditLogs = mock<AdminAuditLogService>();
    return {
      service: new ManagerAuthService(jwt, keyPair, idp, accounts, auditLogs),
      auditLogs,
      keyPair,
      idp,
      accounts,
    };
  }

  const verify = (token: string) =>
    jwt.verify(token, { publicKey: keys.publicKey, algorithms: ["RS256"] });

  it("signs a token with the account's current role", async () => {
    const { service, accounts } = setup({ role: AdminAccountRole.superadmin });
    const { accessToken } = await service.login(
      "code",
      "uri",
      "verifier",
      "127.0.0.1",
    );
    expect(accounts.findByEmail).toHaveBeenCalledWith("manager@gm.gist.ac.kr");
    expect(verify(accessToken)).toMatchObject({
      email: "manager@gm.gist.ac.kr",
      role: AdminAccountRole.superadmin,
      iss: "PotG-Manager",
    });
  });

  it("refuses an email that is not registered", async () => {
    await expect(
      setup().service.login("code", "uri", "verifier", "127.0.0.1"),
    ).rejects.toBeInstanceOf(ForbiddenException);
  });

  it("records token creation failures for verified emails", async () => {
    const { service, auditLogs, keyPair } = setup({
      role: AdminAccountRole.admin,
    });
    const error = new Error("JWT signing unavailable");
    keyPair.getKeyPair.mockRejectedValue(error);

    await expect(
      service.login("code", "uri", "verifier", "127.0.0.1"),
    ).rejects.toBe(error);
    expect(auditLogs.record).toHaveBeenCalledWith({
      action: "login",
      adminEmail: "manager@gm.gist.ac.kr",
      result: "failure",
      targetType: null,
      targetId: null,
      before: null,
      after: null,
      ip: "127.0.0.1",
    });
  });

  it("skips auditing an IdP exchange failure", async () => {
    const { service, auditLogs, idp } = setup();
    const error = new Error("Invalid code");
    idp.exchangeAuthorizationCode.mockRejectedValue(error);

    await expect(
      service.login("code", "uri", "verifier", "127.0.0.1"),
    ).rejects.toBe(error);
    expect(auditLogs.record).not.toHaveBeenCalled();
  });

  it("refuses a non-GIST email", async () => {
    await expect(
      setup().service.createNewJwtToken("a@gmail.com", AdminAccountRole.admin),
    ).rejects.toBeInstanceOf(ForbiddenException);
  });
});
