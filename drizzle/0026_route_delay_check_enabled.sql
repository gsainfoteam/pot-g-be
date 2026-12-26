ALTER TABLE "route" ADD COLUMN "delay_check_enabled" boolean DEFAULT false NOT NULL;
--> statement-breakpoint
-- 기존 환경에서 지정한 UUID만 한 번 이관한다. 빈 목록은 전체 비활성 상태를 유지한다.
DO $$
DECLARE
  route_ids uuid[] := string_to_array(current_setting('potg.delay_check_route_ids'), ',')::uuid[];
BEGIN
  IF EXISTS (
    SELECT 1 FROM unnest(route_ids) AS target(pk)
    WHERE NOT EXISTS (SELECT 1 FROM "route" r WHERE r.pk = target.pk)
  ) THEN
    RAISE EXCEPTION 'DELAY_CHECK_ROUTE_IDS contains unknown route IDs';
  END IF;

  UPDATE "route" SET "delay_check_enabled" = true, "updated_at" = now()
  WHERE pk = ANY(route_ids);
END $$;
