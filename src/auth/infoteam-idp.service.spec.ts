import { generateKeyPairSync } from "node:crypto";
import {
  InternalServerErrorException,
  Logger,
  UnauthorizedException,
} from "@nestjs/common";
import { JwtService } from "@nestjs/jwt";
import { AxiosError } from "axios";
import { of, throwError } from "rxjs";
import { InfoteamIdpService } from "@lib/infoteam-idp";
import { mock } from "../../test/support/mock";

describe("InfoteamIdpService", () => {
  const { publicKey, privateKey } = generateKeyPairSync("rsa", {
    modulusLength: 2048,
  });
  const profile = { sub: "u", name: "N", email: "e", student_id: "1" };
  const user = { uuid: "u", name: "N", email: "e", studentId: "1" };

  async function setup() {
    const http = mock<any>();
    http.get.mockReturnValue(
      of({ data: { keys: [publicKey.export({ format: "jwk" })] } }),
    );
    http.post.mockReturnValue(
      of({ data: { access_token: "client", expires_in: 3600 } }),
    );
    const config = { getOrThrow: (key: string) => key };
    const service = new InfoteamIdpService(
      http,
      config as never,
      new JwtService(),
    );
    await service.onModuleInit();
    http.get.mockReturnValue(of({ data: profile }));
    return { service, http };
  }

  const httpError = (status: number) =>
    throwError(
      () => new AxiosError("x", "x", undefined, undefined, { status } as never),
    );

  beforeEach(() => {
    for (const level of ["log", "error", "debug"] as const) {
      jest.spyOn(Logger.prototype, level).mockImplementation(() => undefined);
    }
  });
  afterEach(() => jest.restoreAllMocks());

  it("maps user info for user and client tokens", async () => {
    const { service } = await setup();
    await expect(service.validateAccessToken("t")).resolves.toMatchObject(user);
    await expect(service.getUserInfo("u")).resolves.toMatchObject(user);
  });

  it.each([
    [401, UnauthorizedException],
    [500, InternalServerErrorException],
  ])("maps an IdP %i", async (status, error) => {
    const { service, http } = await setup();
    http.get.mockReturnValue(httpError(status));
    await expect(service.validateAccessToken("t")).rejects.toBeInstanceOf(
      error,
    );
    await expect(service.getUserInfo("u")).rejects.toBeInstanceOf(error);
  });

  it("verifies id tokens against the IdP key", async () => {
    const { service } = await setup();
    const token = new JwtService().sign(profile, {
      privateKey: privateKey.export({ format: "pem", type: "pkcs8" }),
      algorithm: "RS256",
      issuer: "IDP_URL",
    });
    await expect(service.validateIdToken(token)).resolves.toMatchObject(user);
    await expect(service.validateIdToken("bad")).resolves.toBeNull();
  });

  it("exchanges an authorization code", async () => {
    const { service, http } = await setup();
    await expect(
      service.exchangeAuthorizationCode("c", "uri", "v"),
    ).resolves.toBe("client");
    http.post.mockReturnValue(httpError(400));
    await expect(
      service.exchangeAuthorizationCode("c", "uri"),
    ).rejects.toBeInstanceOf(UnauthorizedException);
  });

  it("fails to start without an IdP key", async () => {
    const { service, http } = await setup();
    http.get.mockReturnValue(of({ data: { keys: [] } }));
    await expect(service.onModuleInit()).rejects.toBeInstanceOf(
      InternalServerErrorException,
    );
    http.get.mockReturnValue(httpError(500));
    await expect(service.onModuleInit()).rejects.toBeInstanceOf(
      InternalServerErrorException,
    );
  });
});
