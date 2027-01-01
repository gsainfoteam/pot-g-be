import { Injectable } from "@nestjs/common";
import { and, desc, eq } from "drizzle-orm";
import { adminAuditLog } from "@drizzle-schema/admin-audit-log";
import { DatabaseService } from "@src/database/database.service";
import { TxType } from "@src/global/types/tx.types";

export type AdminAuditLogEntity = typeof adminAuditLog.$inferSelect;
export type AdminAuditLogFilters = Partial<
  Pick<AdminAuditLogEntity, "action" | "adminEmail" | "targetType" | "targetId">
>;

@Injectable()
export class AdminAuditLogRepository {
  constructor(private readonly dbService: DatabaseService) {}

  async insert(entry: AdminAuditLogEntity, tx: TxType): Promise<void> {
    await tx.insert(adminAuditLog).values(entry);
  }

  async findPage(filters: AdminAuditLogFilters, page: number, size: number) {
    const { action, adminEmail, targetType, targetId } = filters;
    const where = and(
      action != null ? eq(adminAuditLog.action, action) : undefined,
      adminEmail != null ? eq(adminAuditLog.adminEmail, adminEmail) : undefined,
      targetType != null ? eq(adminAuditLog.targetType, targetType) : undefined,
      targetId != null ? eq(adminAuditLog.targetId, targetId) : undefined,
    );

    return this.dbService.db.transaction(
      async (tx) => {
        const items = await tx
          .select()
          .from(adminAuditLog)
          .where(where)
          .orderBy(desc(adminAuditLog.createdAt), desc(adminAuditLog.pk))
          .limit(size)
          .offset(page * size);
        const total = await tx.$count(adminAuditLog, where);
        return { items, total };
      },
      { isolationLevel: "repeatable read" },
    );
  }
}
