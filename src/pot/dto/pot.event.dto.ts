import { ApiProperty } from "@nestjs/swagger";
import { PotEventDto } from "@src/pot/event/v1/dto/pot-event.dto";
import { IsNumber, IsOptional, Max, Min } from "class-validator";
import { Type } from "class-transformer";

export class PotEventListReqDto {
  /**
   * 최대 개수
   * @example 20
   */
  @Type(() => Number)
  @IsNumber()
  @Min(0)
  @Max(50)
  limit: number = 20;

  /**
   * 이 시각(Unix 초) 이전의 이벤트를 조회. 없으면 최신부터
   * @example 1753367849
   */
  @IsOptional()
  @Type(() => Number)
  @IsNumber()
  @Min(0)
  starts_from?: number;

  /**
   * 조회 결과 중 가장 최신 항목(응답 배열의 마지막)의 id 가 이 값이면 제외
   * @example 0
   */
  @IsOptional()
  @Type(() => Number)
  @IsNumber()
  @Min(0)
  except?: number;
}

export class PotEventListResDto {
  /** 오래된 것부터. PotEventDto 는 src/docs/openapi.ts 에서 정의합니다 */
  @ApiProperty({
    type: "array",
    items: { $ref: "#/components/schemas/PotEventDto" },
  })
  events: PotEventDto<any>[];
}
