import { ApiPropertyOptional } from "@nestjs/swagger";
import { Type } from "class-transformer";
import {
  IsArray,
  IsBoolean,
  IsInt,
  IsObject,
  IsOptional,
  IsString,
  IsUUID,
  ValidateNested,
} from "class-validator";

export class AccountInfo {
  /**
   * 저장해 둔 계좌를 사용할지
   * @example false
   */
  @IsBoolean()
  use_exist_info: boolean;
  /**
   * 저장된 계좌를 쓰지 않을 때 은행 ID
   * @example 3f2a1c9d-6b5e-4d71-8a2f-1e0c9b7a5d34
   */
  @ApiPropertyOptional({ nullable: true })
  @IsOptional()
  @IsString()
  bank_pk?: string;
  /**
   * 저장된 계좌를 쓰지 않을 때 계좌번호(`-` 없이)
   * @example 99999999999999
   */
  @ApiPropertyOptional({ nullable: true })
  @IsOptional()
  @IsString()
  account?: string;
  /**
   * 이 계좌를 내 정산 계좌로 저장. 저장된 계좌가 있으면 바꿈
   * @example true
   */
  @ApiPropertyOptional({ nullable: true })
  @IsOptional()
  @IsBoolean()
  need_set?: boolean;
}

export class RequestAccountingRequestDto {
  /**
   * 결제 총액(원). 0 이면 바로 전원 정산 완료
   * @example 14000
   */
  @IsInt()
  total_cost: number;
  /**
   * 1인당 금액(원). `total_cost` 와 `cost_per_user × (대상자 수 + 1)` 의 차이는 5000원 미만
   * @example 4600
   */
  @IsInt()
  cost_per_user: number;
  /** 입금받을 계좌 */
  @IsObject()
  @ValidateNested()
  @Type(() => AccountInfo)
  account_info: AccountInfo;
  /**
   * 송금할 사용자 pk. 요청자 본인은 제외
   * @example ["7c1d9f3e-2a44-4b8a-9c0e-5d2f8a6b1e22"]
   */
  @IsArray()
  @IsUUID(undefined, { each: true })
  requested_user: string[];
}
