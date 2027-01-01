import { IsNotEmpty, IsString } from "class-validator";

export class LogoutRequestDto {
  /**
   * 폐기할 refresh token
   * @example osdifdsuoifsdmnfo34jf23
   */
  @IsNotEmpty()
  @IsString()
  refresh_token: string;
}
