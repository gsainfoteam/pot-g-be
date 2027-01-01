import { IsBoolean, IsOptional } from "class-validator";

export class PushSettingDto {
  /**
   * 채팅 푸시
   * @example true
   */
  @IsOptional()
  @IsBoolean()
  chat_push?: boolean;
  /**
   * 팟 입장·퇴장 푸시
   * @example true
   */
  @IsOptional()
  @IsBoolean()
  pot_in_out_push?: boolean;
  /**
   * 마케팅 푸시
   * @example true
   */
  @IsOptional()
  @IsBoolean()
  marketing_push?: boolean;
}
