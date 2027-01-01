import { E2eContext, E2eUser, travelTo } from "./app";

export const HOUR = 60 * 60_000;
export const UNKNOWN = "00000000-0000-4000-8000-000000000000";

export const potBody = (routeId: string, overrides: object = {}) => ({
  route_id: routeId,
  starts_at: new Date(Date.now() + HOUR),
  ends_at: new Date(Date.now() + 3 * HOUR),
  max_count: 4,
  ...overrides,
});

export async function createPot(
  ctx: E2eContext,
  host: E2eUser,
  guests: E2eUser[] = [],
  overrides: object = {},
) {
  const [route] = await ctx.call("get", "/api/v1/discovery/route", 200);
  const { id } = await ctx.call(
    "post",
    "/api/v1/pot/create",
    201,
    host.token,
    potBody(route.id, overrides),
  );
  for (const guest of guests) {
    await ctx.call("post", `/api/v1/pot/${id}/in`, 201, guest.token, {});
  }
  return id as string;
}

// 출발 시간을 확정하고 정산이 열리는 시각(출발 10분 뒤)으로 시계를 옮김
export async function departPot(ctx: E2eContext, host: E2eUser, potPk: string) {
  await ctx.call(
    "post",
    `/api/v1/pot/${potPk}/departure/confirm`,
    201,
    host.token,
    { departure_time: new Date(Date.now() + 2 * HOUR) },
  );
  travelTo(new Date(Date.now() + 2 * HOUR + 11 * 60_000));
}

// 동시 읽기를 모으고, 행 잠금으로 읽기가 직렬화되면 타임아웃으로 통과함
export function readTogether<T extends object>(
  target: T,
  method: keyof T,
  count: number,
  afterRead?: (index: number, result: any, args: any[]) => void | Promise<void>,
) {
  const original = (target[method] as (...args: any[]) => any).bind(target);
  let arrived = 0;
  let release: () => void;
  const gate = new Promise<void>((resolve) => (release = resolve));
  let firstRead: () => void;
  const first = new Promise<void>((resolve) => (firstRead = resolve));
  const spy = jest.spyOn(target as any, method as string);
  spy.mockImplementation(async (...args: any[]) => {
    const result = await original(...args);
    const index = ++arrived;
    if (index === 1) {
      firstRead();
      const timeout = setTimeout(release, 500);
      void gate.then(() => clearTimeout(timeout));
    }
    if (index === count) release();
    await gate;
    await afterRead?.(index, result, args);
    return result;
  });
  return first;
}
