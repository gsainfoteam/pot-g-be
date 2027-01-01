import { RouteDto } from "@src/discovery/dto/route.dto";
import { PotUsersInfoDto } from "@src/pot/dto/pot.info.dto";

export class PotOverviewDto {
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
  /** 현재 참여 중인 사용자 정보 */
  users_info: PotUsersInfoDto;
}
