import { INestApplication } from "@nestjs/common";
// esModuleInterop 이 꺼져 있어 ws(export =)는 이 형태로만 불러옴
// eslint-disable-next-line @typescript-eslint/no-require-imports
import WebSocket = require("ws");
import { waitFor } from "./app";

export type WsMessage = { type: string; request_id: string; body: any };

// app.listen 뒤에 호출. 받은 메시지를 쌓아 두고 조건으로 꺼내 씀
export async function connectWs(app: INestApplication) {
  const { port } = app.getHttpServer().address();
  const socket = new WebSocket(`ws://127.0.0.1:${port}/ws`);
  const messages: WsMessage[] = [];
  socket.on("message", (data) => messages.push(JSON.parse(data.toString())));
  const closed = new Promise<void>((resolve) => socket.on("close", resolve));
  await new Promise((resolve, reject) => {
    socket.on("open", resolve);
    socket.on("error", reject);
  });

  const send = (type: string, requestId: string, body: object = {}) =>
    socket.send(JSON.stringify({ type, request_id: requestId, body }));

  const next = async (
    type: string,
    match: (message: WsMessage) => boolean = () => true,
  ) => {
    const found = await waitFor(
      async () => messages.find((m) => m.type === type && match(m)),
      Boolean,
    );
    return found as WsMessage;
  };

  const authorize = async (token: string) => {
    const { request_id } = await next("request_authorization");
    send("authorization", request_id, { authorization: token });
    return next("authorization_res");
  };

  const close = () => {
    socket.close();
    return closed;
  };

  const sendRaw = (data: string) => socket.send(data);

  return { messages, closed, close, send, sendRaw, next, authorize };
}
