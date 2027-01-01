import {
  index,
  jsonb,
  pgEnum,
  pgTable,
  timestamp,
  uuid,
  varchar,
} from "drizzle-orm/pg-core";

/*
CREATE TYPE "admin_audit_log_action" AS ENUM (
    'login',
    'admin_create',
    'admin_delete',
    'admin_role_update',
    'route_create',
    'route_update',
    'route_deleted_update',
    'stop_create',
    'stop_update',
    'app_version_update',
    'fofo_message_update',
    'pot_archive_zero_target'
);
CREATE TYPE "admin_audit_log_target_type" AS ENUM ('admin_account', 'route', 'stop', 'app_version', 'fofo_message', 'pot');
CREATE TYPE "admin_audit_log_result" AS ENUM ('success', 'failure');

CREATE TABLE "admin_audit_log" (
    "pk"          uuid                        NOT NULL,
    "admin_email" varchar(64)                 NOT NULL,
    "action"      admin_audit_log_action      NOT NULL,
    "target_type" admin_audit_log_target_type NULL,
    "target_id"   varchar(64)                 NULL,
    "before"      jsonb                       NULL,
    "after"       jsonb                       NULL,
    "result"      admin_audit_log_result      NOT NULL,
    "ip"          varchar(45)                 NULL,
    "created_at"  timestamp with time zone    NOT NULL DEFAULT NOW(),
    PRIMARY KEY ("pk")
);
CREATE INDEX "admin_audit_log_created_at_index" ON "admin_audit_log" ("created_at");
CREATE INDEX "admin_audit_log_admin_email_created_at_index" ON "admin_audit_log" ("admin_email", "created_at");
CREATE INDEX "admin_audit_log_target_type_target_id_created_at_index" ON "admin_audit_log" ("target_type", "target_id", "created_at");

@note: 관리자 계정 삭제 후에도 기록을 보존하기 위해 외래 키를 사용하지 않습니다.
@note: 로그인처럼 대상이 없는 작업은 target_type과 target_id가 NULL입니다.
@note: 업데이트는 변경된 항목만, 삭제는 삭제 전 상태, 생성과 일괄 해산은 처리 결과를 저장합니다.
@note: 실패한 요청은 before와 after 없이 기록합니다.
*/
export const adminAuditLogAction = pgEnum("admin_audit_log_action", [
  "login",
  "admin_create",
  "admin_delete",
  "admin_role_update",
  "route_create",
  "route_update",
  "route_deleted_update",
  "stop_create",
  "stop_update",
  "app_version_update",
  "fofo_message_update",
  "pot_archive_zero_target",
]);

export const adminAuditLogTargetType = pgEnum("admin_audit_log_target_type", [
  "admin_account",
  "route",
  "stop",
  "app_version",
  "fofo_message",
  "pot",
]);

export const adminAuditLogResult = pgEnum("admin_audit_log_result", [
  "success",
  "failure",
]);

export const adminAuditLog = pgTable(
  "admin_audit_log",
  {
    pk: uuid("pk").primaryKey().notNull(),
    adminEmail: varchar("admin_email", { length: 64 }).notNull(),
    action: adminAuditLogAction("action").notNull(),
    targetType: adminAuditLogTargetType("target_type"),
    targetId: varchar("target_id", { length: 64 }),
    before: jsonb("before"),
    after: jsonb("after"),
    result: adminAuditLogResult("result").notNull(),
    ip: varchar("ip", { length: 45 }),
    createdAt: timestamp("created_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
  },
  (table) => [
    index().on(table.createdAt),
    index().on(table.adminEmail, table.createdAt),
    index().on(table.targetType, table.targetId, table.createdAt),
  ],
);
