import { generateKeyPairSync } from "node:crypto";
import { ForbiddenException } from "@nestjs/common";
import { JwtService } from "@nestjs/jwt";
import { AdminAccountRole } from "@src/admin-database/entity/admin-account.entity";
import { mock } from "../../test/support/mock";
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
    return {
      service: new ManagerAuthService(jwt, keyPair, idp, accounts),
      accounts,
    };
  }

  const verify = (token: string) =>
    jwt.verify(token, { publicKey: keys.publicKey, algorithms: ["RS256"] });

  it("signs a token with the account's current role", async () => {
    const { service, accounts } = setup({ role: AdminAccountRole.superadmin });
    const { accessToken } = await service.login("code", "uri", "verifier");
    expect(accounts.findByEmail).toHaveBeenCalledWith("manager@gm.gist.ac.kr");
    expect(verify(accessToken)).toMatchObject({
      email: "manager@gm.gist.ac.kr",
      role: AdminAccountRole.superadmin,
      iss: "PotG-Manager",
    });
  });

  it("refuses an email that is not registered", async () => {
    await expect(
      setup().service.login("code", "uri", "verifier"),
    ).rejects.toBeInstanceOf(ForbiddenException);
  });

  it("refuses a non-GIST email", async () => {
    await expect(
      setup().service.createNewJwtToken("a@gmail.com", AdminAccountRole.admin),
    ).rejects.toBeInstanceOf(ForbiddenException);
  });
});
