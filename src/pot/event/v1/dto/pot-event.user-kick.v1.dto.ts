export class PotEventUserKickV1Dto {
  /**
   * 강퇴한 방장 ID
   * @example 0b7e6a52-9b7e-4f0c-8a53-2f6b9d1c4e10
   */
  host_user_pk: string;
  /**
   * 강퇴된 사용자 ID
   * @example 7c1d9f3e-2a44-4b8a-9c0e-5d2f8a6b1e22
   */
  kicked_user_pk: string;
}
