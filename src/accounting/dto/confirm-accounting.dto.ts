import { Type } from "class-transformer";
import {
  IsArray,
  IsBoolean,
  IsObject,
  IsUUID,
  ValidateNested,
} from "class-validator";

export class AccountingResultDto {
  /**
   * 정산 대상자 ID
   * @example 7c1d9f3e-2a44-4b8a-9c0e-5d2f8a6b1e22
   */
  @IsUUID()
  user_pk: string;
  /**
   * 입금 확인 여부. `false` 로 되돌릴 수 있습니다
   * @example false
   */
  @IsBoolean()
  accounting_done: boolean;
}

export class ConfirmAccountingRequestDto {
  /** 바꿀 대상자만 보내면 됩니다 */
  @IsArray()
  @IsObject({ each: true })
  @ValidateNested({ each: true })
  @Type(() => AccountingResultDto)
  accounting_results: AccountingResultDto[];
}
