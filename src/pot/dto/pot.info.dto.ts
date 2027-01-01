import { ApiProperty } from "@nestjs/swagger";
import { POT_STATUSES } from "@src/pot/model/pot";
import { RouteDto } from "@src/discovery/dto/route.dto";
import { AccountingResultDto } from "@src/accounting/dto/confirm-accounting.dto";

export class PotUserDto {
  /**
   * 사용자 ID. 채팅·이벤트에는 ID 만 오므로 앱에서 보관하세요
   * @example 0b7e6a52-9b7e-4f0c-8a53-2f6b9d1c4e10
   */
  id: string;
  /**
   * 이름. 탈퇴한 사용자는 `unknown`
   * @example 홍길동
   */
  name: string;
  /**
   * 방장 여부
   * @example true
   */
  is_host: boolean;
  /**
   * 지금 참여 중인지. 목록에 표시하기 전에 확인하세요
   * @example true
   */
  is_in_pot: boolean;
}

export class PotUsersInfoDto {
  /**
   * 현재 인원
   * @example 3
   */
  current: number;
  /**
   * 최대 인원
   * @example 4
   */
  total: number;
  /** `/info` 는 한 번이라도 참여한 사용자 전부(퇴장자 포함), `/overview` 는 현재 참여자만 */
  users: PotUserDto[];
}

export class PotAccountingInfoDto {
  /**
   * 정산을 요청한 결제자 ID
   * @example 0b7e6a52-9b7e-4f0c-8a53-2f6b9d1c4e10
   */
  requesting_user?: string;
  /** 정산 대상자별 완료 여부 */
  accounting_results: AccountingResultDto[];
  /**
   * 결제 금액(원)
   * @example 14000
   */
  total_cost?: number;
  /**
   * 1인당 금액(원)
   * @example 4600
   */
  cost_per_user?: number;
  /**
   * 입금받을 은행
   * @example 우리
   */
  bank_name?: string;
  /**
   * 입금받을 계좌(숫자만)
   * @example 99999999999999
   */
  bank_account?: string;
}

export class PotInfoDto {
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
   * `BEFORE_CONFIRMED` 출발 확정 전, `CONFIRMED` 출발 확정(정산 요청 전까지 유지), `WAIT_ACCOUNTING` 정산 전, `ACCOUNTING_DONE` 정산 완료, `ARCHIVED` 해산
   * @example WAIT_ACCOUNTING
   */
  @ApiProperty({ enum: POT_STATUSES })
  status: string;
  /** 참여자 정보 */
  users_info: PotUsersInfoDto;
  /** 정산 정보 */
  accounting_info: PotAccountingInfoDto;
}
