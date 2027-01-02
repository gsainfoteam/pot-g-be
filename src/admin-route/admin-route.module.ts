import { AdminAuditLogModule } from "@src/admin-audit-log/admin-audit-log.module";
import { Module } from "@nestjs/common";
import { DatabaseModule } from "@src/database/database.module";
import { AdminDatabaseModule } from "@src/admin-database/admin-database.module";
import { DiscoveryModule } from "@src/discovery/discovery.module";
import { AdminRouteService } from "@src/admin-route/admin-route.service";
import { AdminRouteController } from "@src/admin-route/admin-route.controller";

@Module({
  imports: [
    AdminAuditLogModule,
    DatabaseModule,
    AdminDatabaseModule,
    DiscoveryModule,
  ],
  providers: [AdminRouteService],
  controllers: [AdminRouteController],
})
export class AdminRouteModule {}
