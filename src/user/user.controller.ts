import { ApiTags } from "@nestjs/swagger";
import {
  ApiErrors,
  ApiResults,
  ApiUserAuth,
} from "@src/global/decorator/api-docs.decorator";
import { Body, Controller, Get, Post, UseGuards } from "@nestjs/common";
import { UserService } from "@src/user/user.service";
import { LoginRequestDto, LoginResponseDto } from "@src/user/dto/login.dto";
import {
  RefreshRequestDto,
  RefreshResponseDto,
} from "@src/user/dto/refresh.dto";
import { BaseResultDto } from "@src/global/dto/base-result.dto";
import { SetDeviceInfoRequestDto } from "@src/user/dto/set-fcm.dto";
import { UserInfoDto } from "@src/user/dto/user-info.dto";
import { PushSettingDto } from "@src/user/dto/push-setting.dto";
import { UserGuard } from "@src/auth/guard/user.guard";
import { GetUser } from "@src/global/decorator/get-user.decorator";
import { UserContext } from "@src/auth/context/user-context.entity";
import { UpdateConsentDto } from "@src/user/dto/update-consent.dto";
import { LogoutRequestDto } from "@src/user/dto/logout.dto";

@ApiTags("user")
@Controller("/api/v1/user")
export class UserController {
  constructor(private readonly userService: UserService) {}

  /**
   * 로그인. token 은 인포팀 IdP access token
   *
   * @remarks 처음 로그인하면 계정이 만들어지고 푸시 설정은 모두 켜집니다.
   */
  @ApiErrors(401, "Unauthorized")
  @ApiErrors(400, "Bad Request Exception")
  @Post("/login")
  async login(@Body() req: LoginRequestDto): Promise<LoginResponseDto> {
    return await this.userService.login(req);
  }

  /**
   * access token 재발급
   *
   * @remarks access token 만 새로 줍니다. IdP token 은 갱신하지 않습니다.
   */
  @ApiErrors(
    401,
    "Refresh token not found",
    "Invalid refresh token",
    "User Not Found",
  )
  @ApiErrors(400, "Bad Request Exception")
  @Post("/refresh")
  async refresh(@Body() req: RefreshRequestDto): Promise<RefreshResponseDto> {
    return this.userService.refresh(req);
  }

  /**
   * FCM 토큰·OS·앱 버전 등록. 빈 값은 무시
   *
   * @remarks 로그인한 뒤 호출해야 이 기기로 푸시가 갑니다.
   */
  @ApiResults()
  @ApiErrors(403, "Device not found")
  @ApiErrors(400, "Bad Request Exception")
  @Post("/device")
  @UseGuards(UserGuard)
  @ApiUserAuth()
  async setDeviceInfo(
    @Body() req: SetDeviceInfoRequestDto,
    @GetUser() userCtx: UserContext,
  ): Promise<BaseResultDto> {
    return this.userService.setDeviceInfo(req, userCtx);
  }

  /** 내 정보 */
  @Get("/info")
  @UseGuards(UserGuard)
  @ApiUserAuth()
  async getUserInfo(@GetUser() userCtx: UserContext): Promise<UserInfoDto> {
    return this.userService.getUserInfo(userCtx);
  }

  /**
   * 푸시 설정. 보낸 항목만 변경
   *
   * @remarks 기기별 설정이며, 응답에는 전체 설정이 옵니다.
   */
  @ApiErrors(400, "Bad Request Exception")
  @Post("/push")
  @UseGuards(UserGuard)
  @ApiUserAuth()
  async setPushSettings(
    @Body() req: PushSettingDto,
    @GetUser() userCtx: UserContext,
  ): Promise<PushSettingDto> {
    return this.userService.setPushSettings(req, userCtx);
  }

  /**
   * 회원 탈퇴
   *
   * @remarks 참여 중인 팟에서 모두 나간 뒤 탈퇴합니다. 계좌·알림 설정·약관 동의·refresh token 은 삭제하고, 이름과 이메일은 지우며, 모든 기기는 로그아웃됩니다.
   * 나갈 수 없는 팟이 있으면 `result` 에 그 사유가 오고 탈퇴되지 않습니다.
   */
  @ApiResults([
    "UNKNOWN",
    "NotYetPaymentConfirmed",
    "NotYetPaymentCompleted",
    "AfterDepartureConfirmed",
  ])
  @Post("/withdraw")
  @UseGuards(UserGuard)
  @ApiUserAuth()
  async withdraw(@GetUser() userCtx: UserContext): Promise<BaseResultDto> {
    return this.userService.withdraw(userCtx);
  }

  /** 약관 동의 추가 */
  @ApiResults()
  @ApiErrors(400, "Bad Request Exception")
  @Post("/consent")
  @UseGuards(UserGuard)
  @ApiUserAuth()
  async consent(
    @Body() req: UpdateConsentDto,
    @GetUser() userCtx: UserContext,
  ): Promise<BaseResultDto> {
    return this.userService.consent(req, userCtx);
  }

  /**
   * 로그아웃
   *
   * @remarks 이 기기로 더 이상 푸시를 보내지 않습니다. 다시 받으려면 로그인하고 `/device` 를 호출하세요.
   */
  @ApiResults()
  @ApiErrors(400, "Bad Request Exception")
  @Post("/logout")
  @UseGuards(UserGuard)
  @ApiUserAuth()
  async logout(
    @Body() req: LogoutRequestDto,
    @GetUser() userCtx: UserContext,
  ): Promise<BaseResultDto> {
    return this.userService.logout(req, userCtx);
  }
}
