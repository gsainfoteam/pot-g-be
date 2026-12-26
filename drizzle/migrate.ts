// scripts/migrate.ts
import { drizzle } from "drizzle-orm/node-postgres";
import { readMigrationFiles } from "drizzle-orm/migrator";
import { PgDialect } from "drizzle-orm/pg-core";
import { Client } from "pg";
import * as dotenv from "dotenv";
import { readFileSync } from "node:fs";
import { join } from "node:path";

// .env 파일 로드
dotenv.config();

async function runMigration() {
  const client = new Client({
    connectionString: process.env.DATABASE_URL,
  });

  const db = drizzle<Record<never, never>, Client>(client);

  console.log("⏳ Running migrations...");

  try {
    client.on("notice", (notice) => {
      if (notice.severity === "WARNING") console.warn(notice.message);
    });
    await client.connect();
    // 0026에서만 읽는 기존 배포 설정. 마이그레이션과 같은 연결에 한정한다.
    const legacyRouteIds = (process.env.DELAY_CHECK_ROUTE_IDS ?? "")
      .split(",")
      .map((id) => id.trim())
      .filter(Boolean);
    await client.query(
      "SELECT set_config('potg.delay_check_route_ids', $1, false)",
      [legacyRouteIds.join(",")],
    );
    const config = {
      migrationsFolder: "./drizzle",
      migrationsSchema: "public",
    };
    const migrations = readMigrationFiles(config);
    const dialect = new PgDialect();

    // Commit 0018 before 0019 uses the newly added PostgreSQL enum values.
    const journal = JSON.parse(
      readFileSync(join(config.migrationsFolder, "meta/_journal.json"), "utf8"),
    ) as { entries: { tag: string; when: number }[] };
    const enumMigration = journal.entries.find(
      ({ tag }) => tag === "0018_delay_check_message_types",
    );
    if (!enumMigration || !Number.isFinite(enumMigration.when)) {
      throw new Error("Missing enum migration boundary in migration journal");
    }
    const enumMigrationTime = enumMigration.when;
    await dialect.migrate(
      migrations.filter(
        ({ folderMillis }) => folderMillis <= enumMigrationTime,
      ),
      db._.session,
      config,
    );
    await dialect.migrate(
      migrations.filter(({ folderMillis }) => folderMillis > enumMigrationTime),
      db._.session,
      config,
    );
    console.log("✅ Migrations completed successfully");
  } catch (error) {
    console.error("❌ Migration failed:", error);
    process.exitCode = 1;
  } finally {
    await client.end();
  }
}

runMigration();
