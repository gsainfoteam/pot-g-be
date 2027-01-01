import { IsOptional, IsString } from "class-validator";
import { ApiPropertyOptional } from "@nestjs/swagger";

export class SetDeviceInfoRequestDto {
  /**
   * FCM 토큰
   * @example 1233444444BiicOTaJd33z:1234567890C3Innd09876-a_abcdefghhh
   */
  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  fcm_token?: string;
  /**
   * Android 는 `AOS`, iPhone 은 `iOS`
   * @example iOS
   */
  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  os?: string;
  /**
   * 앱 버전
   * @example 1.0.0
   */
  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  version?: string;
}
