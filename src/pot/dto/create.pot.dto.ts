import { IsDate, IsInt, IsUUID } from "class-validator";
import { Transform } from "class-transformer";
import { parseSeoulDate } from "@src/global/utils/convert-date";
import { BaseResultDto } from "@src/global/dto/base-result.dto";

export class CreatePotReqDto {
  /**
   * 노선 ID (`GET /api/v1/discovery/route`)
   * @example 550e8400-e29b-41d4-a716-446655440003
   */
  @IsUUID()
  route_id: string;
  /**
   * 출발 가능 시작 시간. 현재 이후
   * @example 2025-05-15T09:00:00+09:00
   */
  @Transform(({ value }) => parseSeoulDate(value))
  @IsDate()
  starts_at: Date;
  /**
   * 출발 가능 종료 시간. 시작 이후 24시간 이내, 지금부터 2주 이내
   * @example 2025-05-15T13:00:00+09:00
   */
  @Transform(({ value }) => parseSeoulDate(value))
  @IsDate()
  ends_at: Date;
  /**
   * 2~4
   * @example 4
   */
  @IsInt()
  max_count: number;
}

export class CreatePotResDto extends BaseResultDto {
  /**
   * 생성된 팟 ID. `result` 가 `OK` 일 때만
   * @example bb148bd4-8ca6-4eb6-b645-864624049f79
   */
  id?: string;
}
