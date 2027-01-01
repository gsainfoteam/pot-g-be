export class PotEventDepartureConfirmV1Dto {
  /**
   * 확정한 사용자(방장) ID
   * @example 0b7e6a52-9b7e-4f0c-8a53-2f6b9d1c4e10
   */
  user_pk: string;
  /**
   * 확정된 출발 시간
   * @example 2025-05-16T00:00:00.000Z
   */
  departure_time: Date;
}
