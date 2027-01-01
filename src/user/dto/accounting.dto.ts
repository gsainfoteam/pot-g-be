export class AccountingDto {
  /**
   * 계좌 설정 여부
   * @example true
   */
  is_set: boolean;
  /**
   * 은행 약칭
   * @example 우리
   */
  bank_short_name?: string;
  /**
   * 계좌번호(`-` 없이)
   * @example 99999999999999
   */
  account?: string;
}
