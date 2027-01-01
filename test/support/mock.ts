import type { UserContext } from "@src/auth/context/user-context.entity";
// Every property read on the returned object is a jest.fn() created on demand.
export function mock<T>(overrides: Record<string, unknown> = {}) {
  const target: Record<string | symbol, unknown> = { ...overrides };
  return new Proxy(target, {
    get(obj, prop) {
      // "then" must stay undefined, or awaiting the mock would hang.
      if (!(prop in obj) && typeof prop === "string" && prop !== "then") {
        obj[prop] = jest.fn();
      }
      return obj[prop];
    },
  }) as unknown as jest.Mocked<T>;
}

/** DatabaseService whose transaction() just runs the callback with `tx`. */
export function mockDatabase() {
  const tx = { tx: true };
  const transaction = jest.fn(async (run: (tx: unknown) => unknown) => run(tx));
  return { dbService: { db: { transaction } } as never, transaction, tx };
}

export const userContext = (userId = "host", devicePk = "device") =>
  ({ userId, devicePk }) as UserContext;
