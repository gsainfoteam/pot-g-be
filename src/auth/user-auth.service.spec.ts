import { generateKeyPairSync } from "node:crypto";
import { Logger, UnauthorizedException } from "@nestjs/common";
import { JwtService } from "@nestjs/jwt";
import { mock } from "../../test/support/mock";
import { UserAuthService } from "./user-auth.service";

describe("UserAuthService", () => {
  const keys = generateKeyPairSync("rsa", {
    modulusLength: 2048,
    publicKeyEncoding: { type: "spki", format: "pem" },
    privateKeyEncoding: { type: "pkcs8", format: "pem" },
  });
  const user = { pk: "user" } as never;
  const device = { pk: "device" } as never;

  function setup() {
    const keyPair = mock<any>();
    keyPair.getKeyPair.mockResolvedValue(keys);
    const tokens = mock<any>();
    const service = new UserAuthService(new JwtService(), keyPair, tokens);
    return { service, tokens };
  }

  beforeEach(() => {
    jest.spyOn(Logger.prototype, "error").mockImplementation(() => undefined);
  });
  afterEach(() => jest.restoreAllMocks());

  it("stores the refresh token behind an opaque hash and verifies it", async () => {
    const { service, tokens } = setup();
    const issued = await service.createNewJwtToken(user, device, {} as never);
    const [stored] = tokens.insert.mock.calls[0];

    expect(issued.refreshToken).toMatch(/^[0-9a-f]{64}$/);
    expect(stored).toMatchObject({
      opaqueHash: issued.refreshToken,
      userPk: "user",
    });
    await expect(
      service.validateAccessToken(issued.accessToken),
    ).resolves.toMatchObject({
      userId: "user",
      devicePk: "device",
      validUntil: expect.any(Date),
    });

    tokens.findByOpaqueHash.mockResolvedValue(stored);
    await expect(
      service.validateOpaqueHash(issued.refreshToken),
    ).resolves.toMatchObject({ userId: "user", devicePk: "device" });
  });

  it("issues a fresh access token on refresh", async () => {
    const { service } = setup();
    const { accessToken } = await service.refreshAccessToken(user, "device");
    await expect(
      service.validateAccessToken(accessToken),
    ).resolves.toMatchObject({ userId: "user", devicePk: "device" });
  });

  it.each([
    ["unknown", null],
    ["tampered", { refreshToken: "not-a-jwt" }],
  ])("rejects an %s refresh token", async (_, stored) => {
    const { service, tokens } = setup();
    tokens.findByOpaqueHash.mockResolvedValue(stored);
    await expect(service.validateOpaqueHash("hash")).rejects.toBeInstanceOf(
      UnauthorizedException,
    );
  });

  it("rejects an invalid access token", async () => {
    const { service } = setup();
    await expect(service.validateAccessToken("bad")).rejects.toBeInstanceOf(
      UnauthorizedException,
    );
  });
});
