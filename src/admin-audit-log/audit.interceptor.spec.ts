import { ExecutionContext, Logger } from "@nestjs/common";
import { Reflector } from "@nestjs/core";
import { lastValueFrom, of, throwError } from "rxjs";
import { AdminAuditLogRepository } from "@src/admin-database/repository/admin-audit-log.admin.repository";
import { mock, mockDatabase } from "../../test/support/mock";
import { AdminAuditLogService } from "./admin-audit-log.service";
import {
  AUDIT_METADATA,
  AuditInterceptor,
  AuditMetadata,
} from "./audit.interceptor";

const actor = { email: "manager@gm.gist.ac.kr" };
const ip = "127.0.0.1";
const pk = "00000000-0000-4000-8000-000000000001";

function setup(
  action: AuditMetadata["action"],
  params: { pk?: string } = { pk },
) {
  const { dbService, tx } = mockDatabase();
  const repository = mock<AdminAuditLogRepository>();
  const service = new AdminAuditLogService(
    dbService,
    repository,
    mock(),
    mock(),
    mock(),
    mock(),
    mock(),
  );
  const snapshot = jest.spyOn(service, "snapshot");
  const handler = jest.fn();
  Reflect.defineMetadata(
    AUDIT_METADATA,
    { action, targetType: "admin_account" },
    handler,
  );
  const context = mock<ExecutionContext>();
  context.getHandler.mockReturnValue(handler);
  context.switchToHttp.mockReturnValue(
    mock({ getRequest: () => ({ user: actor, ip, params }) }),
  );
  const interceptor = new AuditInterceptor(new Reflector(), service);
  return { repository, snapshot, interceptor, context, tx };
}

describe("AuditInterceptor", () => {
  afterEach(() => jest.restoreAllMocks());

  it("records only changed fields and passes through the response", async () => {
    const { interceptor, context, repository, snapshot, tx } =
      setup("admin_role_update");
    const previous = { pk, role: 0, updatedAt: new Date(0), fields: ["same"] };
    snapshot.mockResolvedValueOnce(previous);
    const response = {
      ...previous,
      role: 1,
      updatedAt: new Date(1),
      fields: ["same"],
    };
    snapshot.mockResolvedValueOnce(response);
    const output = await interceptor.intercept(context, {
      handle: () => {
        expect(snapshot).toHaveBeenCalledTimes(1);
        return of(response);
      },
    });

    await expect(lastValueFrom(output)).resolves.toBe(response);
    expect(snapshot).toHaveBeenCalledTimes(2);
    expect(repository.insert).toHaveBeenCalledWith(
      expect.objectContaining({
        adminEmail: actor.email,
        ip,
        targetId: pk,
        targetType: "admin_account",
        action: "admin_role_update",
        result: "success",
        before: { role: 0 },
        after: { role: 1 },
      }),
      tx,
    );
  });

  it("records the entire previous snapshot on delete", async () => {
    const { interceptor, context, repository, snapshot, tx } =
      setup("admin_delete");
    const previous = { pk, role: 0, updatedAt: new Date(0) };
    snapshot.mockResolvedValueOnce(previous);
    const output = await interceptor.intercept(context, {
      handle: () => of(undefined),
    });

    await lastValueFrom(output);
    expect(repository.insert).toHaveBeenCalledWith(
      expect.objectContaining({
        action: "admin_delete",
        targetId: pk,
        result: "success",
        before: previous,
        after: null,
      }),
      tx,
    );
  });

  it("records failures without snapshots and rethrows the original error", async () => {
    const { interceptor, context, repository, snapshot, tx } = setup(
      "admin_role_update",
      { pk: "x".repeat(80) },
    );
    snapshot.mockResolvedValueOnce({ role: 0 });
    const error = new Error("Request failed");
    const output = await interceptor.intercept(context, {
      handle: () => throwError(() => error),
    });

    await expect(lastValueFrom(output)).rejects.toBe(error);
    expect(repository.insert).toHaveBeenCalledWith(
      expect.objectContaining({
        targetId: "x".repeat(64),
        result: "failure",
        before: null,
        after: null,
      }),
      tx,
    );
  });

  it("keeps committed changes on a failed request", async () => {
    const { interceptor, context, repository, snapshot, tx } =
      setup("admin_role_update");
    snapshot.mockResolvedValueOnce({ role: 0 });
    snapshot.mockResolvedValueOnce({ role: 1 });
    const error = new Error("Cache refresh failed");
    const output = await interceptor.intercept(context, {
      handle: () => throwError(() => error),
    });

    await expect(lastValueFrom(output)).rejects.toBe(error);
    expect(repository.insert).toHaveBeenCalledWith(
      expect.objectContaining({
        result: "failure",
        before: { role: 0 },
        after: { role: 1 },
      }),
      tx,
    );
  });

  it("returns the handler response when the audit write fails", async () => {
    const { interceptor, context, repository } = setup("admin_create", {
      pk: undefined,
    });
    const logger = jest
      .spyOn(Logger.prototype, "error")
      .mockImplementation(() => {});
    repository.insert.mockRejectedValue(new Error("Insert failed"));
    const response = { pk };
    const output = await interceptor.intercept(context, {
      handle: () => of(response),
    });

    await expect(lastValueFrom(output)).resolves.toBe(response);
    expect(logger).toHaveBeenCalledWith("Failed to record admin audit log");
    expect(repository.insert).toHaveBeenCalledTimes(1);
  });
});
