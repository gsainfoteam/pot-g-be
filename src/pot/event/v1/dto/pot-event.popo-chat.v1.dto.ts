import {
  fofoActionBtnType,
  FofoActionBtnStringType,
  fofoChatType,
} from "@drizzle-schema/fofo-chat-msg";
import { ApiProperty } from "@nestjs/swagger";
import { StoredFofoChatType } from "@src/fofo/fofo-chat-type";

export class PotEventPopoChatV1Dto {
  /**
   * 안내 종류
   * @example popo-departure-confirmed-v1
   */
  // Existing mobile clients consume this v1 payload key.
  @ApiProperty({
    enum: [...fofoChatType.enumValues, "popo-delay-check-request-v1"],
  })
  popo_chat_type: StoredFofoChatType;
  /**
   * 변수가 이미 채워진 문구. 그대로 표시하면 됩니다
   * @example '출발 시간이 확정되었습니다.'
   */
  content: string;
  /**
   * 말풍선에 붙일 버튼. 없으면 빈 배열
   * @example ["taxi-call-btn"]
   */
  @ApiProperty({ enum: fofoActionBtnType.enumValues, isArray: true })
  action_btns: FofoActionBtnStringType[];
}
