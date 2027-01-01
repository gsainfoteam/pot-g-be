export class StopDto {
  /**
   * 정류장 ID
   * @example 550e8400-e29b-41d4-a716-446655440005
   */
  id: string;
  /**
   * 정류장 이름
   * @example 지스트
   */
  name: string;
  /**
   * 위도
   * @example 35.2293323
   */
  lat: number;
  /**
   * 경도
   * @example 126.8476869
   */
  lng: number;
}
