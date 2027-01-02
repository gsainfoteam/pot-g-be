import { AdminAuditLogModule } from "@src/admin-audit-log/admin-audit-log.module";
import { Module } from "@nestjs/common";
import { join } from "node:path";
import { ServeStaticModule } from "@nestjs/serve-static";
import { DatabaseModule } from "./database/database.module";
import { ConfigModule } from "./config/config.module";
import { UserModule } from "@src/user/user.module";
import { AuthModule } from "@src/auth/auth.module";
import { KeyPairModule } from "@src/keypair/key-pair.module";
import { DiscoveryModule } from "@src/discovery/discovery.module";
import { AccountingModule } from "@src/accounting/accounting.module";
import { PotModule } from "@src/pot/pot.module";
import { WebsocketModule } from "@src/websocket/websocket.module";
import { ScheduleModule } from "@nestjs/schedule";
import { FcmModule } from "@src/fcm/fcm.module";
import { AppVersionModule } from "@src/app-version/app-version.module";
import { AdminAccountModule } from "@src/admin-account/admin-account.module";
import { AdminRouteModule } from "@src/admin-route/admin-route.module";
import { AdminPotModule } from "@src/admin-pot/admin-pot.module";
import { SlackModule } from "nestjs-slack";
import { ConfigService } from "@nestjs/config";
import { HealthModule } from "./health/health.module";
import { AdminUserModule } from "@src/admin-user/admin-user.module";
import { AdminFofoMessageModule } from "@src/admin-fofo-message/admin-fofo-message.module";
import { AdminDashboardModule } from "./admin-dashboard/admin-dashboard.module";

@Module({
  imports: [
    AdminAuditLogModule,
    ServeStaticModule.forRoot({
      // 빌드 결과물 기준 __dirname: dist/src -> ../../admin/dist
      rootPath: join(__dirname, "..", "..", "admin", "dist"),
      exclude: ["/api/{*any}"],
    }),
    ConfigModule,
    DatabaseModule,
    UserModule,
    AuthModule,
    KeyPairModule,
    DiscoveryModule,
    AccountingModule,
    PotModule,
    WebsocketModule,
    ScheduleModule.forRoot(),
    FcmModule,
    AppVersionModule,
    AdminAccountModule,
    AdminRouteModule,
    AdminPotModule,
    HealthModule,
    SlackModule.forRootAsync({
      imports: [ConfigModule],
      isGlobal: true,
      useFactory: (configService: ConfigService) => {
        const SlackWebHookURL = configService.get<string>("SLACK_WEBHOOK_URL");
        const SlackReportWebhookURL = configService.get<string>(
          "SLACK_REPORT_WEBHOOK_URL",
        );
        if (SlackWebHookURL && SlackReportWebhookURL) {
          return {
            type: "webhook",
            channels: [
              {
                name: "bug",
                url: SlackWebHookURL,
              },
              {
                name: "report",
                url: SlackReportWebhookURL,
              },
            ],
            defaultChannel: "bug",
          };
        }

        // https://github.com/bjerkio/nestjs-slack/blob/v2.0.0/src/slack.module.ts
        // type: "stdout" 관련 74~86줄
        return {
          type: "stdout",
        };
      },
      inject: [ConfigService],
    }),
    AdminUserModule,
    AdminFofoMessageModule,
    AdminDashboardModule,
  ],
  controllers: [],
  providers: [],
})
export class AppModule {}
