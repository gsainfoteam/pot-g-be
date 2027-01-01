import * as admin from "firebase-admin";
import { Logger } from "@nestjs/common";
import { FcmService } from "./fcm.service";
import { FcmLocalService } from "./fcm-local.service";

const send = jest.fn();
const sendEachForMulticast = jest.fn();
jest.mock("firebase-admin", () => ({
  apps: [],
  app: jest.fn(),
  initializeApp: jest.fn(),
  credential: { cert: jest.fn() },
  messaging: () => ({ send, sendEachForMulticast }),
}));

describe("FcmService", () => {
  const config = (values: Record<string, string>) =>
    ({ get: (key: string) => values[key] }) as never;
  const full = {
    FIREBASE_PROJECT_ID: "p",
    FIREBASE_PRIVATE_KEY: "a\\nb",
    FIREBASE_CLIENT_EMAIL: "e",
  };
  const service = new FcmService(config(full));

  beforeEach(() => {
    jest.clearAllMocks();
    for (const level of ["log", "error", "warn", "debug"] as const) {
      jest.spyOn(Logger.prototype, level).mockImplementation(() => undefined);
    }
  });
  afterEach(() => jest.restoreAllMocks());

  it("initializes with real newlines in the key", async () => {
    await service.onModuleInit();
    expect(admin.credential.cert).toHaveBeenCalledWith(
      expect.objectContaining({ privateKey: "a\nb" }),
    );
  });

  it("refuses to start without configuration", async () => {
    await expect(new FcmService(config({})).onModuleInit()).rejects.toThrow(
      "Firebase configuration is missing",
    );
  });

  it("reports single send results", async () => {
    send.mockResolvedValueOnce("id");
    const message = { fcmToken: "token", title: "t", body: "b" };
    await expect(
      service.sendPushNotification({
        ...message,
        actionButtonText: "go",
        deepLink: "/x",
      }),
    ).resolves.toMatchObject({ success: true, messageId: "id" });
    send.mockRejectedValueOnce(new Error("nope"));
    await expect(service.sendPushNotification(message)).resolves.toMatchObject({
      success: false,
      error: "nope",
    });
  });

  it("maps multicast results back to their tokens", async () => {
    sendEachForMulticast.mockResolvedValue({
      successCount: 1,
      failureCount: 1,
      responses: [
        { success: true, messageId: "1" },
        { success: false, error: { message: "bad", code: "messaging/x" } },
      ],
    });
    await expect(
      service.sendBulkPushNotification({
        fcmTokens: ["a", "b"],
        title: "t",
        body: "b",
        actionButtonText: "go",
      }),
    ).resolves.toMatchObject({
      success: false,
      totalSent: 1,
      totalFailed: 1,
      results: [
        { success: true, fcmToken: "a" },
        { success: false, errorCode: "messaging/x", fcmToken: "b" },
      ],
    });
  });

  it("validates tokens with a dry run", async () => {
    await expect(service.validateFcmToken("short")).resolves.toBe(false);
    await expect(service.validateFcmToken("long-enough-token")).resolves.toBe(
      true,
    );
    expect(send).toHaveBeenCalledWith(expect.anything(), true);
    send.mockRejectedValueOnce({ code: "x" });
    await expect(service.validateFcmToken("long-enough-token")).resolves.toBe(
      false,
    );
  });

  it("has a local stand-in that accepts everything", async () => {
    const local = new FcmLocalService();
    await expect(
      local.sendPushNotification({ fcmToken: "t", title: "t", body: "b" }),
    ).resolves.toMatchObject({ success: true });
    await expect(
      local.sendBulkPushNotification({
        fcmTokens: ["a", "b"],
        title: "t",
        body: "b",
      }),
    ).resolves.toMatchObject({ totalSent: 2, totalFailed: 0 });
    await expect(local.validateFcmToken("short")).resolves.toBe(false);
    await expect(local.validateFcmToken("long-enough-token")).resolves.toBe(
      true,
    );
  });
});
