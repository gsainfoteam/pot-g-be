import { ApiProperty } from "@nestjs/swagger";
import { IsUUID } from "class-validator";

export class KickUserReqDto {
  /**
   * 강퇴할 사용자 ID
   * @example 7c1d9f3e-2a44-4b8a-9c0e-5d2f8a6b1e22
   */
  @ApiProperty({ format: "uuid" })
  @IsUUID()
  user_id: string;
}
