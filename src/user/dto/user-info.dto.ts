import { PushSettingDto } from "@src/user/dto/push-setting.dto";
import { AccountingDto } from "@src/user/dto/accounting.dto";

export class UserInfoDto {
  /**
   * 사용자 ID
   * @example 0b7e6a52-9b7e-4f0c-8a53-2f6b9d1c4e10
   */
  id: string;
  /**
   * 이름
   * @example 홍길동
   */
  name: string;
  /**
   * 이메일
   * @example gildong@example.com
   */
  email: string;
  /** 이 기기의 푸시 설정 */
  push_setting: PushSettingDto;
  /** 정산 계좌 */
  accounting: AccountingDto;
  /**
   * 동의한 약관 이름
   * @example ["terms-of-service-v1.0"]
   */
  terms: string[];
}
