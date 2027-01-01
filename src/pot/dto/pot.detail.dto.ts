import { ApiProperty } from "@nestjs/swagger";
import { POT_STATUSES } from "@src/pot/model/pot";
import { RouteDto } from "@src/discovery/dto/route.dto";

export class PotDetailDto {
  /**
   * 팟 ID
   * @example bb148bd4-8ca6-4eb6-b645-864624049f79
   */
  id: string;
  /**
   * 팟 이름 (예: 지송 1a2b)
   * @example 지유bb14
   */
  name: string;
  /** 노선 */
  route: RouteDto;
  /**
   * 출발 가능 시작 시간
   * @example 2025-05-16T07:00:00+09:00
   */
  starts_at: string;
  /**
   * 출발 가능 종료 시간
   * @example 2025-05-16T10:00:00+09:00
   */
  ends_at: string;
  /**
   * 확정된 출발 시간. 확정된 경우에만
   * @example 2025-05-16T09:00:00+09:00
   */
  departure_time?: string;
  /**
   * 현재 인원
   * @example 1
   */
  current: number;
  /**
   * 최대 인원
   * @example 4
   */
  total: number;
  /**
   * `BEFORE_CONFIRMED` 출발 확정 전, `CONFIRMED` 출발 확정(정산 요청 전까지 유지), `WAIT_ACCOUNTING` 정산 전, `ACCOUNTING_DONE` 정산 완료, `ARCHIVED` 해산
   * @example BEFORE_CONFIRMED
   */
  @ApiProperty({ enum: POT_STATUSES })
  status: string;
  /**
   * 정산이 요청된 팟의 총 결제 금액(원). 내가 낼 금액이 아닙니다
   * @example 14000
   */
  accounting_requested?: number;
}
