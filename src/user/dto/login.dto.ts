import { IsNotEmpty, IsString } from "class-validator";

export class LoginRequestDto {
  /**
   * 인포팀 IdP access token
   * @example <idp_access_token>
   */
  @IsNotEmpty()
  @IsString()
  token: string;
  /**
   * 기기 고유 ID
   * @example 00000000-0000-4000-8000-000000000001
   */
  @IsNotEmpty()
  @IsString()
  device_id: string;
}

export class LoginResponseDto {
  /**
   * PotG access token(6시간)
   * @example eyJhbGciOiJSUzI1NiIsInR5cCI6IkpXVCJ9...
   */
  access_token: string;
  /**
   * PotG refresh token(30일). 불투명한 문자열이므로 디코딩하지 마세요
   * @example 3f9a1c0e7b2d4856a1f0c9e8d7b6a5948372615049382716a0b1c2d3e4f5a6b7
   */
  refresh_token: string;
}
