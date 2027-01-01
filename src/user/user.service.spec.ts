import {
  ForbiddenException,
  InternalServerErrorException,
  UnauthorizedException,
} from "@nestjs/common";
import { mock, mockDatabase, userContext } from "../../test/support/mock";
import { BaseResultDto } from "@src/global/dto/base-result.dto";
import { UserService } from "./user.service";

describe("UserService", () => {
  const ctx = userContext("user", "device-pk");

  function setup() {
    const { dbService, transaction, tx } = mockDatabase();
    const deps = {
      idp: mock<any>(),
      auth: mock<any>(),
      users: mock<any>(),
      devices: mock<any>(),
      alarms: mock<any>(),
      consents: mock<any>(),
      tokens: mock<any>(),
      banks: mock<any>(),
      broadcasting: mock<any>(),
      pots: mock<any>(),
    };
    const service = new UserService(
      dbService,
      deps.idp,
      deps.auth,
      deps.users,
      deps.devices,
      deps.alarms,
      deps.consents,
      deps.tokens,
      deps.banks,
      deps.broadcasting,
      deps.pots,
    );
    return { service, transaction, tx, ...deps };
  }

  describe("login", () => {
    const req = { token: "idp", device_id: "phone" };
    function loginSetup() {
      const s = setup();
      s.idp.validateAccessToken.mockResolvedValue({
        uuid: "sub",
        name: "N",
        email: "e",
      });
      s.auth.createNewJwtToken.mockResolvedValue({
        accessToken: "a",
        refreshToken: "r",
      });
      s.devices.insert.mockResolvedValue({ pk: "new-device" });
      return s;
    }

    it("creates the user, device and alarm settings on first login", async () => {
      const { service, users, devices, alarms } = loginSetup();
      users.insert.mockResolvedValue({ pk: "user" });
      await expect(service.login(req)).resolves.toEqual({
        access_token: "a",
        refresh_token: "r",
      });
      expect(users.insert).toHaveBeenCalledWith(
        { isDeleted: false, idpSub: "sub", name: "N", email: "e" },
        expect.anything(),
      );
      expect(devices.insert).toHaveBeenCalledWith(
        expect.objectContaining({ userFk: "user", deviceId: "phone" }),
        expect.anything(),
      );
      expect(alarms.insert).toHaveBeenCalledWith(
        expect.objectContaining({ deviceFk: "new-device", chatPush: true }),
        expect.anything(),
      );
    });

    it.each([
      ["reuses a known device", { pk: "known" }, 0],
      ["adds an unknown device", null, 1],
    ])("%s", async (_, existing, inserts) => {
      const { service, users, devices } = loginSetup();
      users.findUserByIdpSub.mockResolvedValue({ pk: "user" });
      devices.findByDeviceIdAndUserFk.mockResolvedValue(existing);
      await service.login(req);
      expect(users.insert).not.toHaveBeenCalled();
      expect(devices.insert).toHaveBeenCalledTimes(inserts);
    });

    it("fails when the user cannot be created", async () => {
      const { service } = loginSetup();
      await expect(service.login(req)).rejects.toBeInstanceOf(
        InternalServerErrorException,
      );
    });
  });

  describe("refresh", () => {
    const req = { refresh_token: "hash" };

    it("issues a new access token", async () => {
      const { service, auth, users } = setup();
      auth.validateOpaqueHash.mockResolvedValue({
        userId: "user",
        devicePk: "device-pk",
      });
      users.findUserByPk.mockResolvedValue({ pk: "user" });
      auth.refreshAccessToken.mockResolvedValue({ accessToken: "a" });
      await expect(service.refresh(req)).resolves.toEqual({
        access_token: "a",
      });
    });

    it.each([
      ["no user id", {}],
      ["a deleted user", { userId: "user" }],
    ])("rejects %s", async (_, payload) => {
      const { service, auth } = setup();
      auth.validateOpaqueHash.mockResolvedValue(payload);
      await expect(service.refresh(req)).rejects.toBeInstanceOf(
        UnauthorizedException,
      );
      expect(auth.refreshAccessToken).not.toHaveBeenCalled();
    });
  });

  describe("setDeviceInfo", () => {
    it("overwrites only the given fields and logs the device in", async () => {
      const { service, devices } = setup();
      devices.findByPkAndUserFk.mockResolvedValue({
        fcmToken: "old",
        os: "ios",
        version: "1",
        loggedIn: false,
      });
      await service.setDeviceInfo({ version: "2" } as never, ctx);
      expect(devices.update).toHaveBeenCalledWith(
        { fcmToken: "old", os: "ios", version: "2", loggedIn: true },
        expect.anything(),
      );
    });

    it("refuses a device of another user", async () => {
      const { service, devices } = setup();
      await expect(
        service.setDeviceInfo({} as never, ctx),
      ).rejects.toBeInstanceOf(ForbiddenException);
      expect(devices.update).not.toHaveBeenCalled();
    });
  });

  it("returns user info with agreed terms", async () => {
    const { service, users, consents } = setup();
    users.getUserInfoByPk.mockResolvedValue({
      pk: "user",
      name: "N",
      email: "e",
      pushSetting: {},
      accounting: {},
    });
    consents.findByUserFk.mockResolvedValue([{ term: "tos" }]);
    await expect(service.getUserInfo(ctx)).resolves.toMatchObject({
      id: "user",
      terms: ["tos"],
    });
    users.getUserInfoByPk.mockResolvedValue(null);
    await expect(service.getUserInfo(ctx)).rejects.toBeInstanceOf(
      UnauthorizedException,
    );
  });

  describe("setPushSettings", () => {
    it("creates settings with everything else off", async () => {
      const { service, alarms } = setup();
      await expect(
        service.setPushSettings({ chat_push: true } as never, ctx),
      ).resolves.toEqual({
        chat_push: true,
        marketing_push: false,
        pot_in_out_push: false,
      });
      expect(alarms.insert).toHaveBeenCalled();
    });

    it.each([
      ["writes a change", { chat_push: false, marketing_push: true }, 1],
      ["skips a no-op", { chat_push: true }, 0],
      ["writes the in/out toggle", { pot_in_out_push: false }, 1],
    ])("%s", async (_, req, writes) => {
      const { service, alarms } = setup();
      alarms.findByDeviceFk.mockResolvedValue({
        chatPush: true,
        marketingPush: false,
        potInOutPush: true,
      });
      await service.setPushSettings(req as never, ctx);
      expect(alarms.update).toHaveBeenCalledTimes(writes);
    });
  });

  describe("withdraw", () => {
    it("removes everything and drops live connections", async () => {
      const s = setup();
      s.pots.leaveUserFromAllPot.mockResolvedValue(BaseResultDto.OK);
      s.broadcasting.disconnectUser.mockImplementation(() => {
        throw new Error("ignored");
      });
      await expect(s.service.withdraw(ctx)).resolves.toEqual({ result: "OK" });
      for (const remove of [
        s.alarms.deleteByUserFk,
        s.banks.deleteByUserPk,
        s.consents.deleteByUserFk,
        s.tokens.deleteByUserPk,
        s.devices.logoutAllWithUserFk,
        s.users.withdraw,
      ]) {
        expect(remove).toHaveBeenCalledWith("user", s.tx);
      }
    });

    it("reports why a pot could not be left and keeps the account", async () => {
      const { service, pots, users, broadcasting } = setup();
      pots.leaveUserFromAllPot.mockResolvedValue({
        result: "NotYetPaymentConfirmed",
      });
      await expect(service.withdraw(ctx)).resolves.toEqual({
        result: "NotYetPaymentConfirmed",
      });
      expect(users.withdraw).not.toHaveBeenCalled();
      expect(broadcasting.disconnectUser).not.toHaveBeenCalled();
    });

    it("reports UNKNOWN for other failures", async () => {
      const { service, transaction } = setup();
      transaction.mockRejectedValue(new Error("db"));
      await expect(service.withdraw(ctx)).resolves.toEqual({
        result: "UNKNOWN",
      });
    });
  });

  describe("consent", () => {
    it("inserts each new term once", async () => {
      const { service, consents } = setup();
      consents.findByUserFk.mockResolvedValue([{ term: "a" }]);
      await service.consent(
        { required_terms: ["a", "b"], optional_terms: ["b", "c"] } as never,
        ctx,
      );
      expect(consents.bulkInsert).toHaveBeenCalledWith(
        [
          { userFk: "user", term: "b" },
          { userFk: "user", term: "c" },
        ],
        expect.anything(),
      );
    });

    it("does not write when nothing is new", async () => {
      const { service, consents, transaction } = setup();
      consents.findByUserFk.mockResolvedValue([]);
      await service.consent({} as never, ctx);
      expect(transaction).not.toHaveBeenCalled();
    });
  });

  describe("logout", () => {
    it("revokes the refresh token and logs the device out", async () => {
      const { service, devices, tokens } = setup();
      devices.findByPkAndUserFk.mockResolvedValue({ loggedIn: true });
      await service.logout({ refresh_token: "hash" }, ctx);
      expect(tokens.deleteByOpaqueHash).toHaveBeenCalledWith(
        "hash",
        expect.anything(),
      );
      expect(devices.update).toHaveBeenCalledWith(
        { loggedIn: false },
        expect.anything(),
      );
    });

    it("is a no-op for an unknown device", async () => {
      const { service, transaction } = setup();
      await expect(
        service.logout({ refresh_token: "hash" }, ctx),
      ).resolves.toEqual({ result: "OK" });
      expect(transaction).not.toHaveBeenCalled();
    });
  });
});
