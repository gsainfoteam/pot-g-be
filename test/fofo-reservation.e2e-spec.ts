// 순환 참조가 main.ts 와 같은 순서로 풀리도록 AppModule(support/app)을 먼저 불러옴
import { createE2eApp, E2eContext, E2eUser, waitFor } from "./support/app";
import { and, eq } from "drizzle-orm";
import { fofoChatDelivery } from "@drizzle-schema/fofo-chat-delivery";
import { fofoChatReservation } from "@drizzle-schema/fofo-chat-reservation";
import { potEvent } from "@drizzle-schema/pot-event";
import { potRoom } from "@drizzle-schema/pot-room";
import { FofoChatDeliveryRepository } from "@src/database/repository/fofo-chat-delivery.repository";
import { FofoService } from "@src/fofo/fofo.service";

const HOUR = 60 * 60_000;

describe("fofo reservation and delivery", () => {
  let ctx: E2eContext;
  let fofo: FofoService;
  let deliveries: FofoChatDeliveryRepository;
  let host: E2eUser;
  let routeId: string;

  beforeAll(async () => {
    ctx = await createE2eApp();
    await ctx.reset();
    fofo = ctx.app.get(FofoService);
    deliveries = ctx.app.get(FofoChatDeliveryRepository);
    host = await ctx.login("host");
    // 오프라인 사용자에게는 FCM 토큰이 있어야 푸시가 감
    await ctx.post("/api/v1/user/device", host, { fcm_token: "e2e-token" });
    routeId = (await ctx.get("/api/v1/discovery/route"))[0].id;
  });

  afterAll(() => ctx.close());

  const reservations = (potPk: string) =>
    ctx.db
      .select()
      .from(fofoChatReservation)
      .where(eq(fofoChatReservation.potFk, potPk));

  const popoEvents = (potPk: string) =>
    ctx.db
      .select()
      .from(potEvent)
      .where(and(eq(potEvent.potFk, potPk), eq(potEvent.type, "popo_chat_v1")));

  // 팟을 만들고, 지정한 예약의 발송 시각을 과거로 당김
  async function duePot(type: string) {
    const { id: potPk } = await ctx.post("/api/v1/pot/create", host, {
      route_id: routeId,
      starts_at: new Date(Date.now() + 8 * HOUR).toISOString(),
      ends_at: new Date(Date.now() + 9 * HOUR).toISOString(),
      max_count: 4,
    });
    const rows = await waitFor(
      () => reservations(potPk),
      (r) => r.length === 2,
    );
    const reservation = rows.find((r) => r.fofoChatMsgType === type);
    await ctx.db
      .update(fofoChatReservation)
      .set({ sendAfter: new Date(Date.now() - 1000) })
      .where(eq(fofoChatReservation.pk, reservation.pk));
    return { potPk: potPk as string, pk: reservation.pk };
  }

  it("sends a reservation once when processed concurrently", async () => {
    const { potPk, pk } = await duePot("popo-departure-confirm-request-v1");
    ctx.fcm.sent.length = 0;

    await Promise.all(
      Array.from({ length: 5 }, () =>
        fofo.processReservedFofoChatReservation(pk),
      ),
    );

    expect(await popoEvents(potPk)).toHaveLength(1);
    expect(await reservations(potPk)).toHaveLength(1);
    expect(ctx.fcm.sent).toHaveLength(1);
    expect(
      await ctx.db
        .select()
        .from(fofoChatDelivery)
        .where(eq(fofoChatDelivery.pk, pk)),
    ).toEqual([]);
  });

  it("skips a reservation locked by another transaction", async () => {
    const { potPk, pk } = await duePot("popo-departure-confirm-request-v1");

    await ctx.db.transaction(async (tx) => {
      await tx
        .select()
        .from(fofoChatReservation)
        .where(eq(fofoChatReservation.pk, pk))
        .for("update");
      // 잠긴 행은 기다리지 않고 건너뜀
      await fofo.processReservedFofoChatReservation(pk);
    });

    expect(await popoEvents(potPk)).toEqual([]);
    await fofo.processReservedFofoChatReservation(pk);
    expect(await popoEvents(potPk)).toHaveLength(1);
  });

  it("archives the pot and drops its reservations", async () => {
    const { potPk, pk } = await duePot(
      "popo-auto-archive-no-departure-confirm-v1",
    );

    await fofo.processReservedFofoChatReservation(pk);

    const [room] = await ctx.db
      .select()
      .from(potRoom)
      .where(eq(potRoom.pk, potPk));
    expect(room.isArchived).toBe(true);
    expect(await reservations(potPk)).toEqual([]);
  });

  it("lets only one worker claim a delivery until the lease expires", async () => {
    const { potPk, pk } = await duePot("popo-departure-confirm-request-v1");
    await ctx.db.transaction((tx) =>
      deliveries.insert(
        { pk, potFk: potPk, potName: "e2e", userPks: [host.id], events: [] },
        tx,
      ),
    );

    const readyPks = async () =>
      (await deliveries.findReady()).map((d) => d.pk);
    expect(await readyPks()).toContain(pk);

    const claims = await Promise.all(
      Array.from({ length: 5 }, () => deliveries.claim(pk)),
    );
    const [first, ...rest] = claims.filter(Boolean);
    expect(rest).toEqual([]);
    expect(await readyPks()).not.toContain(pk);

    await ctx.db
      .update(fofoChatDelivery)
      .set({ leaseUntil: new Date(Date.now() - 1000) })
      .where(eq(fofoChatDelivery.pk, pk));
    expect(await readyPks()).toContain(pk);
    const second = await deliveries.claim(pk);
    expect(second.leaseToken).not.toBe(first.leaseToken);
    // 점유를 잃은 작업자는 진행 상황을 덮어쓰지 못함
    await expect(
      deliveries.saveProgress(pk, first.leaseToken, {}),
    ).rejects.toThrow("Reserved delivery lease lost");
  });
});
