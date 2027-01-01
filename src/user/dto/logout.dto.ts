import { IsNotEmpty, IsString } from "class-validator";

export class LogoutRequestDto {
  /**
   * 폐기할 refresh token
   * @example 3f9a1c0e7b2d4856a1f0c9e8d7b6a5948372615049382716a0b1c2d3e4f5a6b7
   */
  @IsNotEmpty()
  @IsString()
  refresh_token: string;
}
