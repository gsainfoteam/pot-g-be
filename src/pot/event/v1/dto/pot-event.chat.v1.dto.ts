export class PotEventChatV1Dto {
  /**
   * 보낸 사용자 ID
   * @example 0b7e6a52-9b7e-4f0c-8a53-2f6b9d1c4e10
   */
  from: string;
  /**
   * 채팅 내용
   * @example '안녕! 택시타자!'
   */
  content: string;
}
