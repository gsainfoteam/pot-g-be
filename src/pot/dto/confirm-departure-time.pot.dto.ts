import { IsDate } from "class-validator";
import { Transform } from "class-transformer";
import { parseSeoulDate } from "@src/global/utils/convert-date";

export class ConfirmDepartureTimeDto {
  /**
   * 확정할 출발 시간. 현재 이후이며 출발 가능 시간 범위 안
   * @example 2025-05-16T09:00:00+09:00
   */
  @IsDate()
  @Transform(({ value }) => parseSeoulDate(value))
  departure_time: Date;
}
