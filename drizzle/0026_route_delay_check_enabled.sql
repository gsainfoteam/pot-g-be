ALTER TABLE "route" ADD COLUMN "delay_check_enabled" boolean DEFAULT false NOT NULL;
--> statement-breakpoint
-- 기존 서버처럼 등록된 노선과 일치하는 값만 이관한다.
DO $$
DECLARE
  route_ids text[] := ARRAY(
    SELECT DISTINCT lower(trim(id))
    FROM unnest(string_to_array(current_setting('potg.delay_check_route_ids', true), ',')) AS ids(id)
    WHERE trim(id) <> ''
  );
  migrated integer;
BEGIN
  UPDATE "route" SET "delay_check_enabled" = true, "updated_at" = now()
  WHERE pk::text = ANY(route_ids);
  GET DIAGNOSTICS migrated = ROW_COUNT;
  IF migrated < cardinality(route_ids) THEN
    RAISE WARNING '0026: skipped % invalid or unknown DELAY_CHECK_ROUTE_IDS entries',
      cardinality(route_ids) - migrated;
  END IF;
END $$;
