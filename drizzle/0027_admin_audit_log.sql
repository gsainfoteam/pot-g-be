CREATE TYPE "public"."admin_audit_log_action" AS ENUM('login', 'admin_create', 'admin_delete', 'admin_role_update', 'route_create', 'route_update', 'route_deleted_update', 'stop_create', 'stop_update', 'app_version_update', 'fofo_message_update', 'pot_archive_zero_target');--> statement-breakpoint
CREATE TYPE "public"."admin_audit_log_result" AS ENUM('success', 'failure');--> statement-breakpoint
CREATE TYPE "public"."admin_audit_log_target_type" AS ENUM('admin_account', 'route', 'stop', 'app_version', 'fofo_message', 'pot');--> statement-breakpoint
CREATE TABLE "admin_audit_log" (
	"pk" uuid PRIMARY KEY NOT NULL,
	"admin_email" varchar(64) NOT NULL,
	"action" "admin_audit_log_action" NOT NULL,
	"target_type" "admin_audit_log_target_type",
	"target_id" varchar(64),
	"before" jsonb,
	"after" jsonb,
	"result" "admin_audit_log_result" NOT NULL,
	"ip" varchar(45),
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE INDEX "admin_audit_log_created_at_index" ON "admin_audit_log" USING btree ("created_at");--> statement-breakpoint
CREATE INDEX "admin_audit_log_admin_email_created_at_index" ON "admin_audit_log" USING btree ("admin_email","created_at");--> statement-breakpoint
CREATE INDEX "admin_audit_log_target_type_target_id_created_at_index" ON "admin_audit_log" USING btree ("target_type","target_id","created_at");