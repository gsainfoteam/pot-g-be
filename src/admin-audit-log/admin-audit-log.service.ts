import { Injectable, Logger } from "@nestjs/common";
import { randomUUID } from "node:crypto";
import { FofoChatStringType } from "@drizzle-schema/fofo-chat-msg";
import { AdminAccountRepository } from "@src/admin-database/repository/admin-account.repository";
import {
  AdminAuditLogEntity,
  AdminAuditLogRepository,
} from "@src/admin-database/repository/admin-audit-log.admin.repository";
import { FofoChatMsgAdminRepository } from "@src/admin-database/repository/fofo-chat-msg.admin.repository";
import { RouteAdminRepository } from "@src/admin-database/repository/route.admin.repository";
import { DatabaseService } from "@src/database/database.service";
import { AppVersionRepository } from "@src/database/repository/app-version.repository";
import { StopsRepository } from "@src/database/repository/stops.repository";
import {
  AdminAuditLogListReqDto,
  AdminAuditLogListResDto,
} from "./dto/admin-audit-log.dto";

type AuditEntry = Omit<AdminAuditLogEntity, "pk" | "createdAt">;

@Injectable()
export class AdminAuditLogService {
  private readonly logger = new Logger(AdminAuditLogService.name);

  constructor(
    private readonly dbService: DatabaseService,
    private readonly auditLogs: AdminAuditLogRepository,
    private readonly accounts: AdminAccountRepository,
    private readonly routes: RouteAdminRepository,
    private readonly stops: StopsRepository,
    private readonly fofoMessages: FofoChatMsgAdminRepository,
    private readonly appVersion: AppVersionRepository,
  ) {}

  async record(entry: AuditEntry): Promise<void> {
    try {
      await this.dbService.db.transaction((tx) =>
        this.auditLogs.insert(
          { ...entry, pk: randomUUID(), createdAt: new Date() },
          tx,
        ),
      );
    } catch {
      this.logger.error("Failed to record admin audit log");
    }
  }

  async snapshot(
    targetType: NonNullable<AuditEntry["targetType"]>,
    id: string | null,
  ): Promise<object | null> {
    try {
      if (targetType === "app_version") return await this.appVersion.findOne();
      if (id === null) return null;

      switch (targetType) {
        case "admin_account":
          return await this.accounts.findByPk(id);
        case "route":
          return await this.routes.findByPk(id);
        case "stop":
          return await this.stops.findByPk(id);
        case "fofo_message":
          return await this.fofoMessages.findByType(id as FofoChatStringType);
        default:
          return null;
      }
    } catch {
      // Param pipes run after the interceptor starts.
      return null;
    }
  }

  async list(query: AdminAuditLogListReqDto): Promise<AdminAuditLogListResDto> {
    const { page, size, action, admin_email, target_type, target_id } = query;
    const { items, total } = await this.auditLogs.findPage(
      {
        action,
        adminEmail: admin_email,
        targetType: target_type,
        targetId: target_id,
      },
      page,
      size,
    );
    return {
      items: items.map((entry) => ({
        pk: entry.pk,
        admin_email: entry.adminEmail,
        action: entry.action,
        target_type: entry.targetType,
        target_id: entry.targetId,
        before: entry.before,
        after: entry.after,
        result: entry.result,
        ip: entry.ip,
        created_at: entry.createdAt,
      })),
      total,
      page,
      size,
    };
  }
}
