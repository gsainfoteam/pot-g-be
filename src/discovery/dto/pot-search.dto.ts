import {
  IsDate,
  IsNumber,
  IsOptional,
  IsUUID,
  Max,
  Min,
} from "class-validator";
import { Transform, Type } from "class-transformer";
import { parseSeoulDate } from "@src/global/utils/convert-date";

export class PotSearchDto {
  /**
   * 노선 ID. 없으면 전체
   * @example 550e8400-e29b-41d4-a716-446655440003
   */
  @IsOptional()
  @IsUUID()
  route_id?: string;

  /**
   * 이 시각 이후까지 출발 가능한 팟. 없으면 제한 없음
   * @example 2025-05-15
   */
  @IsOptional()
  @IsDate()
  @Transform(({ value }) => parseSeoulDate(value))
  starts_at?: Date;

  /**
   * 이 시각 이전부터 출발 가능한 팟. 없으면 제한 없음
   * @example 2025-06-10
   */
  @IsOptional()
  @IsDate()
  @Transform(({ value }) => parseSeoulDate(value))
  ends_at?: Date;

  /**
   * 페이지 번호(0부터). 건너뛰는 개수는 `offset * limit`
   * @example 0
   */
  @Type(() => Number)
  @IsNumber()
  @Min(0)
  offset: number = 0;

  /**
   * 페이지 크기. 1~100
   * @example 10
   */
  @Type(() => Number)
  @IsNumber()
  @Min(1)
  @Max(100)
  limit: number = 20;
}
