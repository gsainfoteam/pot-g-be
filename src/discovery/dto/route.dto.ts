import { StopDto } from "@src/discovery/dto/stop.dto";

export class RouteDto {
  /**
   * 노선 ID
   * @example 550e8400-e29b-41d4-a716-446655440003
   */
  id: string;
  /** 출발 정류장 */
  from: StopDto;
  /** 도착 정류장 */
  to: StopDto;
}
