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

// 경쟁 조건을 항상 재현함: count 개의 호출이 모두 읽기를 마친 뒤에야 다음으로 넘어감
export function readTogether<T extends object>(
  target: T,
  method: keyof T,
  count: number,
) {
  const original = (target[method] as (...args: any[]) => any).bind(target);
  let arrived = 0;
  let release: () => void;
  const gate = new Promise<void>((resolve) => (release = resolve));
  const spy = jest.spyOn(target as any, method as string);
  spy.mockImplementation(async (...args: any[]) => {
    const result = await original(...args);
    if (++arrived === count) release();
    await gate;
    return result;
  });
  return spy;
}
