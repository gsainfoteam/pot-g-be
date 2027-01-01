export class PotEventAccountingRequestV1Dto {
  /**
   * 정산을 요청한 결제자 ID
   * @example 0b7e6a52-9b7e-4f0c-8a53-2f6b9d1c4e10
   */
  request_user_pk: string;
  /**
   * 입금해야 하는 사용자 ID
   * @example ["7c1d9f3e-2a44-4b8a-9c0e-5d2f8a6b1e22"]
   */
  requested_users_pk: string[];
  /**
   * 결제 총액(원)
   * @example 14000
   */
  total_cost: number;
  /**
   * 1인당 금액(원)
   * @example 4600
   */
  cost_per_user: number;
  /**
   * 은행 ID
   * @example 3f2a1c9d-6b5e-4d71-8a2f-1e0c9b7a5d34
   */
  bank_pk: string;
  /**
   * 은행 약칭
   * @example 우리
   */
  bank_name: string;
  /**
   * 계좌번호(숫자만)
   * @example 99999999999999
   */
  bank_account: string;
}
