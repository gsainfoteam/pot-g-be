export class RefreshRequestDto {
  /**
   * 로그인에서 받은 refresh token
   * @example osdifdsuoifsdmnfo34jf23
   */
  refresh_token: string;
}

export class RefreshResponseDto {
  /**
   * 새 access token. refresh token 은 바뀌지 않습니다
   * @example eyJhbGciOiJSUzI1NiIsInR5cCI6IkpXVCJ9...
   */
  access_token: string;
}
