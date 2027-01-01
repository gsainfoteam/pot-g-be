import { IsNotEmpty, IsUUID, Length } from "class-validator";

export class ReportUserReqDto {
  /**
   * 신고 대상 사용자 ID. 퇴장한 사용자도 가능
   * @example 7c1d9f3e-2a44-4b8a-9c0e-5d2f8a6b1e22
   */
  @IsUUID()
  report_target_id: string;

  /**
   * 신고 사유. 500자 이하
   * @example '약속 시간에 나타나지 않았어요'
   */
  @IsNotEmpty()
  @Length(0, 500)
  reason: string;
}
