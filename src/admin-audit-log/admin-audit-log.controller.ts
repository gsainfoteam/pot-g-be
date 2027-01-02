import { Controller, Get, Query, UseGuards } from "@nestjs/common";
import { ManagerGuard } from "@src/auth/guard/manager.guard";
import { SuperAdminGuard } from "@src/auth/guard/super-admin.guard";
import { AdminAuditLogService } from "./admin-audit-log.service";
import {
  AdminAuditLogListReqDto,
  AdminAuditLogListResDto,
} from "./dto/admin-audit-log.dto";

@Controller("/api/manager/v1/audit-log")
@UseGuards(ManagerGuard, SuperAdminGuard)
export class AdminAuditLogController {
  constructor(private readonly auditLogs: AdminAuditLogService) {}

  @Get()
  async list(
    @Query() query: AdminAuditLogListReqDto,
  ): Promise<AdminAuditLogListResDto> {
    return this.auditLogs.list(query);
  }
}
