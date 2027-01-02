import { AdminAuditLogModule } from "@src/admin-audit-log/admin-audit-log.module";
import { Module } from "@nestjs/common";
import { DatabaseModule } from "@src/database/database.module";
import { AdminDatabaseModule } from "@src/admin-database/admin-database.module";
import { AdminAccountService } from "@src/admin-account/admin-account.service";
import { AdminAccountController } from "@src/admin-account/admin-account.controller";

@Module({
  imports: [AdminAuditLogModule, DatabaseModule, AdminDatabaseModule],
  providers: [AdminAccountService],
  controllers: [AdminAccountController],
})
export class AdminAccountModule {}
