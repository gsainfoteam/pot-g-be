import { IsNotEmpty, IsString } from "class-validator";

export class ChangeAccountingRequestDto {
  /**
   * 은행 ID (`GET /api/v1/accounting/bank`)
   * @example 3f2a1c9d-6b5e-4d71-8a2f-1e0c9b7a5d34
   */
  @IsNotEmpty()
  @IsString()
  bank_pk: string;
  /**
   * 계좌번호. `-` 없이 숫자 5~20자리
   * @example 99999999999999
   */
  @IsString()
  account: string;
}
