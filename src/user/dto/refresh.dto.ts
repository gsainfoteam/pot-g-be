import { IsString } from "class-validator";

export class RefreshRequestDto {
  /**
   * 로그인에서 받은 refresh token
   * @example 3f9a1c0e7b2d4856a1f0c9e8d7b6a5948372615049382716a0b1c2d3e4f5a6b7
   */
  @IsString()
  refresh_token: string;
}

export class RefreshResponseDto {
  /**
   * 새 access token. refresh token 은 바뀌지 않습니다
   * @example eyJhbGciOiJSUzI1NiIsInR5cCI6IkpXVCJ9...
   */
  access_token: string;
}
