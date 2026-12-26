ALTER TABLE "route" ADD COLUMN "delay_check_enabled" boolean DEFAULT false NOT NULL;
--> statement-breakpoint
-- 기존 지연 확인 대상인 광주송정역·유스퀘어 출발, 지스트 도착 노선만 활성화한다.
UPDATE "route" AS r
SET "delay_check_enabled" = true, "updated_at" = now()
FROM "stops" AS departure, "stops" AS arrival
WHERE r.from_stop_fk = departure.pk
  AND r.to_stop_fk = arrival.pk
  AND departure.name_kor IN ('광주송정역', '광주(유•스퀘어)')
  AND arrival.name_kor = '지스트';
