import {
  CallHandler,
  ExecutionContext,
  Injectable,
  NestInterceptor,
} from "@nestjs/common";
import { Reflector } from "@nestjs/core";
import { Request } from "express";
import { isDeepStrictEqual } from "node:util";
import { catchError, mergeMap } from "rxjs";
import {
  adminAuditLogAction,
  adminAuditLogTargetType,
} from "@drizzle-schema/admin-audit-log";
import { ManagerContext } from "@src/auth/context/manager-context.entity";
import { AdminAuditLogService } from "./admin-audit-log.service";

export const AUDIT_METADATA = Symbol("adminAudit");
export type AuditMetadata = {
  action: (typeof adminAuditLogAction.enumValues)[number];
  targetType: (typeof adminAuditLogTargetType.enumValues)[number];
};

@Injectable()
export class AuditInterceptor implements NestInterceptor {
  constructor(
    private readonly reflector: Reflector,
    private readonly auditLogs: AdminAuditLogService,
  ) {}

  async intercept(context: ExecutionContext, next: CallHandler) {
    const metadata = this.reflector.get<AuditMetadata>(
      AUDIT_METADATA,
      context.getHandler(),
    );
    const { user, ip, params } = context
      .switchToHttp()
      .getRequest<Request & { user: ManagerContext }>();
    const id = params.pk ?? params.type ?? null;
    const entry = {
      ...metadata,
      adminEmail: user.email,
      ip: ip ?? null,
      targetId: id === null ? null : Array.from(id).slice(0, 64).join(""),
    };
    const hasSnapshot = id !== null || metadata.targetType === "app_version";
    const snapshot = hasSnapshot
      ? await this.auditLogs.snapshot(metadata.targetType, id)
      : null;

    return next.handle().pipe(
      catchError(async (error: unknown) => {
        await this.auditLogs.record({
          ...entry,
          result: "failure",
          before: null,
          after: null,
        });
        throw error;
      }),
      mergeMap(async (response: unknown) => {
        let before: object | null = null;
        let after: unknown = null;

        if (!hasSnapshot) {
          const target = Array.isArray(response) ? response[0] : response;
          if (
            target &&
            typeof target === "object" &&
            "pk" in target &&
            typeof target.pk === "string"
          ) {
            entry.targetId = Array.from(target.pk).slice(0, 64).join("");
          }
          after = response;
        } else if (metadata.action === "admin_delete") {
          before = snapshot;
        } else {
          const updated = await this.auditLogs.snapshot(
            metadata.targetType,
            id,
          );
          if (snapshot && updated) {
            const previous = new Map(Object.entries(snapshot));
            const changes = Object.entries(updated).filter(
              ([key, value]) =>
                key !== "updatedAt" &&
                !isDeepStrictEqual(previous.get(key), value),
            );
            before = Object.fromEntries(
              changes.map(([key]) => [key, previous.get(key)]),
            );
            after = Object.fromEntries(changes);
          }
        }

        await this.auditLogs.record({
          ...entry,
          result: "success",
          before,
          after,
        });
        return response;
      }),
    );
  }
}
