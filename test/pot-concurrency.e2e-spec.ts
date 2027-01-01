import { potEvent, PotEventStringType } from "@drizzle-schema/pot-event";
import { potRoom } from "@drizzle-schema/pot-room";
import { PotEventAdminRepository } from "@src/admin-database/repository/pot-event.admin.repository";
import { PotEventRepository } from "@src/database/repository/pot-event.repository";
import { PotRoomRepository } from "@src/database/repository/pot-room.repository";
import { and, eq } from "drizzle-orm";
import { createE2eApp, E2eContext, E2eUser } from "./support/app";
import { createPot, departPot, HOUR, readTogether } from "./support/fixtures";
import { connectWs } from "./support/ws";

describe("pot event concurrency", () => {
  let ctx: E2eContext;
  let host: E2eUser;
  let guest: E2eUser;

  beforeAll(async () => {
    ctx = await createE2eApp();
    await ctx.reset();
    host = await ctx.login("host");
    guest = await ctx.login("guest");
  });

  afterEach(() => {
    jest.useRealTimers();
    jest.restoreAllMocks();
  });

  afterAll(() => ctx.close());

  const post = (id: string, path: string, who: E2eUser, body = {}) =>
    ctx.post(`/api/v1/pot/${id}/${path}`, who, body);
  const events = (id: string, type: PotEventStringType) =>
    ctx.db
      .select()
      .from(potEvent)
      .where(and(eq(potEvent.potFk, id), eq(potEvent.type, type)));
  const gateReads = () =>
    readTogether(ctx.app.get(PotEventRepository), "findByIdWithoutChat", 2);

  // 먼저 시작한 요청을 커밋한 뒤 두 번째 요청이 읽은 상태를 사용하게 함.
  async function commitFirst<T, U>(
    first: () => Promise<T>,
    second: () => Promise<U>,
  ) {
    const read = readTogether(
      ctx.app.get(PotEventRepository),
      "findByIdWithoutChat",
      2,
      async (index) => {
        if (index === 2) await firstResult;
      },
    );
    const firstResult = first();
    await read;
    return Promise.all([firstResult, second()]);
  }

  it("returns OK twice for simultaneous joins by the same user and stores one event", async () => {
    const id = await createPot(ctx, host);
    gateReads();
    const results = await Promise.all([
      post(id, "in", guest),
      post(id, "in", guest),
    ]);
    expect(results).toEqual([{ result: "OK" }, { result: "OK" }]);
    expect(await events(id, "user_in_v1")).toHaveLength(1);
  });

  it("accepts only one of two concurrent leaves by the same member", async () => {
    const id = await createPot(ctx, host, [guest]);
    gateReads();
    const results = await Promise.all([
      post(id, "out", guest),
      post(id, "out", guest),
    ]);
    expect(results.map((r) => r.result).sort()).toEqual(["OK", "UserNotInPot"]);
    expect(await events(id, "user_leave_v1")).toHaveLength(1);
  });

  it("archives once when both remaining members leave concurrently", async () => {
    const id = await createPot(ctx, host, [guest]);
    gateReads();
    const results = await Promise.all([
      post(id, "out", host),
      post(id, "out", guest),
    ]);
    expect(results).toEqual([{ result: "OK" }, { result: "OK" }]);
    expect(await events(id, "archive_v1")).toHaveLength(1);
  });

  it("accepts only one of two concurrent kicks of the same member", async () => {
    const id = await createPot(ctx, host, [guest]);
    gateReads();
    const kick = () => post(id, "kick", host, { user_id: guest.id });
    const results = await Promise.all([kick(), kick()]);
    expect(results.map((r) => r.result).sort()).toEqual(["OK", "UserNotInPot"]);
    expect(await events(id, "user_kick_v1")).toHaveLength(1);
  });

  it("rejects a join after the last member leaves and archives", async () => {
    const id = await createPot(ctx, host);
    const [left, joined] = await commitFirst(
      () => post(id, "out", host),
      () => post(id, "in", guest),
    );
    expect(left.result).toBe("OK");
    expect(joined.result).toBe("PotAlreadyClosed");
    expect(await events(id, "user_in_v1")).toHaveLength(0);
  });

  it("rejects departure confirmation when the host leaves first", async () => {
    const id = await createPot(ctx, host, [guest]);
    const [left, confirmed] = await commitFirst(
      () => post(id, "out", host),
      () =>
        post(id, "departure/confirm", host, {
          departure_time: new Date(Date.now() + 2 * HOUR),
        }),
    );
    expect(left.result).toBe("OK");
    expect(confirmed.result).toBe("NotAHost");
    expect(await events(id, "departure_confirm_v1")).toHaveLength(0);
  });

  it("rejects a chat when the sender is kicked first", async () => {
    const id = await createPot(ctx, host, [guest]);
    const socket = await connectWs(ctx.app);
    try {
      await socket.authorize(guest.token);
      const [kicked, chat] = await commitFirst(
        () => post(id, "kick", host, { user_id: guest.id }),
        () => {
          socket.send("send_chat", "after-kick", {
            pot_pk: id,
            message: "hello",
          });
          return socket.next(
            "send_chat_res",
            (message) => message.request_id === "after-kick",
          );
        },
      );
      expect(kicked.result).toBe("OK");
      expect(chat.body.result).toBe("UserNotInPot");
      expect(await events(id, "chat_v1")).toHaveLength(0);
    } finally {
      await socket.close();
    }
  });

  it("archives once when two managers force-archive the same pot", async () => {
    const id = await createPot(ctx, host);
    const token = await ctx.manager("archive@gm.gist.ac.kr");
    await departPot(ctx, host, id);
    const [bank] = await ctx.get("/api/v1/accounting/bank", host);
    await ctx.post(`/api/v1/accounting/pot/${id}/request`, host, {
      total_cost: 0,
      cost_per_user: 0,
      requested_user: [],
      account_info: {
        use_exist_info: false,
        bank_pk: bank.id,
        account: "12345",
      },
    });
    readTogether(
      ctx.app.get(PotEventAdminRepository),
      "findEventsWithoutChat",
      2,
    );
    const archive = () =>
      ctx.call(
        "post",
        "/api/manager/v1/pot/archive-zero-target",
        201,
        token,
        {},
      );
    const results = await Promise.all([archive(), archive()]);
    expect(results.flatMap((r) => r.archived_pot_pks)).toEqual([id]);
    expect(await events(id, "archive_v1")).toHaveLength(1);
  });

  it("withdraws two users sharing two pots without a deadlock and archives both pots", async () => {
    const ids = [
      await createPot(ctx, host, [guest]),
      await createPot(ctx, guest, [host]),
    ];
    readTogether(
      ctx.app.get(PotRoomRepository),
      "getUserPotRoomList",
      2,
      (_index, rooms, [user]) => {
        rooms.sort(
          (a, b) => (user === host.id ? 1 : -1) * a.pk.localeCompare(b.pk),
        );
      },
    );
    const results = await Promise.all(
      [host, guest].map((user) => ctx.post("/api/v1/user/withdraw", user)),
    );
    expect(results).toEqual([{ result: "OK" }, { result: "OK" }]);
    for (const id of ids) {
      expect(await events(id, "user_leave_v1")).toHaveLength(2);
      expect(await events(id, "archive_v1")).toHaveLength(1);
      const [room] = await ctx.db
        .select()
        .from(potRoom)
        .where(eq(potRoom.pk, id));
      expect(room.isArchived).toBe(true);
    }
  });
});
