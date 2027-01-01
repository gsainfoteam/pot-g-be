export class BankDto {
  /**
   * 은행 ID (`bank_pk`)
   * @example 3f2a1c9d-6b5e-4d71-8a2f-1e0c9b7a5d34
   */
  id: string;
  /**
   * 증권사 여부
   * @example false
   */
  is_securities: boolean;
  /**
   * 은행 전체 이름
   * @example '우리 은행'
   */
  bank_full_name: string;
  /**
   * 로고 이미지 URL
   * @example https://naver.com
   */
  logo: string;
}
