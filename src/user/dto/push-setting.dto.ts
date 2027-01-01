export class PushSettingDto {
  /**
   * 채팅 푸시
   * @example true
   */
  chat_push?: boolean;
  /**
   * 팟 입장·퇴장 푸시
   * @example true
   */
  pot_in_out_push?: boolean;
  /**
   * 마케팅 푸시
   * @example true
   */
  marketing_push?: boolean;
}
