import { createE2eApp, E2eContext, E2eUser, waitFor } from "./support/app";
import { connectWs } from "./support/ws";
import { createPot, UNKNOWN } from "./support/fixtures";

describe("websocket chat", () => {
  let ctx: E2eContext;
  let a: E2eUser;
  let b: E2eUser;
  let c: E2eUser;
  let potPk: string;

  const chat = (message: string) => ({ pot_pk: potPk, message });
  const isChat =
    (message: string) =>
    ({ body }: { body: any }) =>
      body.event_type === "chat_v1" && body.data.content === message;

  async function connected(user: E2eUser) {
    const client = await connectWs(ctx.app);
    await client.authorize(user.token);
    return client;
  }

  beforeAll(async () => {
    ctx = await createE2eApp();
    await ctx.reset();
    a = await ctx.login("a");
    b = await ctx.login("b");
    c = await ctx.login("c");
    // c 만 푸시를 받을 수 있는 기기를 등록
    for (const user of [b, c]) {
      await ctx.call("post", "/api/v1/user/device", 201, user.token, {
        fcm_token: `fcm-${user.id}`,
        os: "ios",
        version: "1.0.0",
      });
    }
    const [route] = await ctx.call("get", "/api/v1/discovery/route", 200);
    potPk = (
      await ctx.call("post", "/api/v1/pot/create", 201, a.token, {
        route_id: route.id,
        starts_at: new Date(Date.now() + 8 * 3_600_000),
        ends_at: new Date(Date.now() + 9 * 3_600_000),
        max_count: 4,
      })
    ).id;
    for (const user of [b, c]) {
      await ctx.call("post", `/api/v1/pot/${potPk}/in`, 201, user.token, {});
    }
  });

  afterAll(() => ctx.close());

  const pushesTo = (user: E2eUser, body: string) =>
    ctx.fcm.sent.filter(
      (push) => push.fcmTokens.includes(`fcm-${user.id}`) && push.body === body,
    );

  it("delivers a chat to online members and pushes to offline ones", async () => {
    const sender = await connected(a);
    const receiver = await connected(b);

    sender.send("send_chat", "r1", chat("hello"));

    expect((await sender.next("send_chat_res")).body).toEqual({
      response_code: 200,
      result: "OK",
    });
    const event = await receiver.next("pot_event_receive", isChat("hello"));
    expect(event.body).toMatchObject({
      pot_pk: potPk,
      data: { from: a.id, content: "hello" },
    });
    receiver.send("pot_event_receive_res", event.request_id);
    await waitFor(
      async () => pushesTo(c, "hello"),
      (pushes) => pushes.length === 1,
    );
    expect(pushesTo(b, "hello")).toEqual([]);

    const events = await ctx.call(
      "get",
      `/api/v1/pot/${potPk}/events?limit=1`,
      200,
      a.token,
    );
    expect(events.events[0].data.content).toBe("hello");
    await sender.close();
    await receiver.close();
  });

  it("falls back to push when an online member does not acknowledge", async () => {
    const sender = await connected(a);
    const silent = await connected(b);
    const silentTablet = await connected(b);
    const acking = await connected(c);

    sender.send("send_chat", "r2", chat("ping"));
    const event = await acking.next("pot_event_receive", isChat("ping"));
    acking.send("pot_event_receive_res", event.request_id);
    await silent.next("pot_event_receive", isChat("ping"));

    // 서버는 10초 동안 응답을 기다린 뒤 푸시를 보냄
    await new Promise((resolve) => setTimeout(resolve, 11_000));
    // 알려진 버그: 응답 없는 연결마다 한 번씩 보내서, 같은 기기에 두 번 감
    expect(pushesTo(b, "ping")).toHaveLength(2);
    expect(pushesTo(c, "ping")).toEqual([]);
    for (const client of [sender, silent, silentTablet, acking])
      await client.close();
  });

  it("holds a chat sent before authorization until authorized", async () => {
    const client = await connectWs(ctx.app);
    const auth = await client.next("request_authorization");
    client.send("send_chat", "r3", chat("early"));
    client.send("authorization", auth.request_id, { authorization: a.token });

    const sent = await client.next(
      "send_chat_res",
      (m) => m.request_id === "r3",
    );
    expect(sent.body).toEqual({ response_code: 200, result: "OK" });
    await client.next("pot_event_receive", isChat("early"));
    await client.close();
  });

  it("does not authorize an invalid token", async () => {
    const client = await connectWs(ctx.app);
    const auth = await client.next("request_authorization");
    client.send("authorization", auth.request_id, { authorization: "bad" });
    client.send("send_chat", "r4", chat("intruder"));
    await new Promise((resolve) => setTimeout(resolve, 500));

    expect(client.messages.map((m) => m.type)).toEqual([
      "request_authorization",
    ]);
    const { events } = await ctx.call(
      "get",
      `/api/v1/pot/${potPk}/events?limit=50`,
      200,
      a.token,
    );
    expect(events.map((e: any) => e.data.content)).not.toContain("intruder");
    await client.close();
  });

  it("rejects a chat to a pot the sender is not in", async () => {
    const outsider = await ctx.login("outsider");
    const client = await connected(outsider);

    client.send("send_chat", "r5", chat("let me in"));

    expect((await client.next("send_chat_res")).body).toEqual({
      response_code: 400,
      result: "UserNotInPot",
    });
    await client.close();
  });

  it("ignores malformed and unknown messages and repeats authorization", async () => {
    const client = await connectWs(ctx.app);
    client.sendRaw("not json");
    client.send("nonsense", "r6");
    await client.authorize(a.token);

    client.send("authorization", "again", { authorization: a.token });

    await client.next("authorization_res", (m) => m.request_id === "again");
    client.send("send_chat", "r7", { pot_pk: UNKNOWN, message: "x" });
    expect((await client.next("send_chat_res")).body.result).toBe(
      "PotNotExist",
    );
    await client.close();
  });

  it("delivers to every connection of a member and stops after a kick", async () => {
    const guest = await ctx.login("kicked");
    const pot = await createPot(ctx, a, [guest]);
    const sender = await connected(a);
    const phone = await connected(guest);
    const tablet = await connected(guest);
    const say = (id: string, message: string) =>
      sender.send("send_chat", id, { pot_pk: pot, message });

    say("k1", "to-both");
    await phone.next("pot_event_receive", isChat("to-both"));
    await tablet.next("pot_event_receive", isChat("to-both"));

    await ctx.call("post", `/api/v1/pot/${pot}/kick`, 201, a.token, {
      user_id: guest.id,
    });
    say("k2", "after-kick");
    const sent = await sender.next(
      "send_chat_res",
      (m) => m.request_id === "k2",
    );
    expect(sent.body).toEqual({ response_code: 200, result: "OK" });
    await sender.next("pot_event_receive", isChat("after-kick"));
    await new Promise((resolve) => setTimeout(resolve, 300));

    for (const client of [phone, tablet])
      expect(client.messages.filter(isChat("after-kick"))).toEqual([]);
    await Promise.all([sender, phone, tablet].map((client) => client.close()));
  });

  // 아래는 알려진 버그를 지금 동작 그대로 고정. 고치면 실패하므로 그때 바꿈
  it("known bug: accepts empty, missing and huge chat messages", async () => {
    const client = await connected(a);

    for (const [id, message] of [
      ["m1", ""],
      ["m2", undefined],
      ["m3", "a".repeat(100_000)],
    ]) {
      client.send("send_chat", id as string, { pot_pk: potPk, message });
      const res = await client.next(
        "send_chat_res",
        (m) => m.request_id === id,
      );
      expect(res.body.result).toBe("OK");
    }
    await client.close();
  });

  it("disconnects a user who withdraws", async () => {
    const leaver = await ctx.login("leaver");
    const client = await connected(leaver);

    await ctx.call("post", "/api/v1/user/withdraw", 201, leaver.token, {});

    await client.closed;
  });
});
