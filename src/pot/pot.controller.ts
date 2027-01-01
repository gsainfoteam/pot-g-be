import {
  ApiErrors,
  ApiResults,
  ApiUserAuth,
} from "@src/global/decorator/api-docs.decorator";
import { ApiTags } from "@nestjs/swagger";
import {
  Body,
  Controller,
  Get,
  Param,
  ParseUUIDPipe,
  Post,
  Query,
  UseGuards,
} from "@nestjs/common";
import { PotService } from "@src/pot/pot.service";
import { CreatePotReqDto, CreatePotResDto } from "@src/pot/dto/create.pot.dto";
import { UserGuard } from "@src/auth/guard/user.guard";
import { GetUser } from "@src/global/decorator/get-user.decorator";
import { UserContext } from "@src/auth/context/user-context.entity";
import { BaseResultDto } from "@src/global/dto/base-result.dto";
import { MyPotResDto } from "@src/pot/dto/my.pot.dto";
import { PotInfoDto } from "@src/pot/dto/pot.info.dto";
import {
  PotEventListReqDto,
  PotEventListResDto,
} from "@src/pot/dto/pot.event.dto";
import { PotOverviewDto } from "@src/pot/dto/pot.overview.dto";
import { ConfirmDepartureTimeDto } from "@src/pot/dto/confirm-departure-time.pot.dto";
import { KickUserReqDto } from "@src/pot/dto/kick-user.pot.dto";
import { ReportUserReqDto } from "@src/pot/dto/report-user.pot.dto";

@ApiTags("pot")
@ApiUserAuth()
@Controller("/api/v1/pot")
export class PotController {
  constructor(private readonly potService: PotService) {}

  /**
   * 팟 생성
   *
   * @remarks 만든 사람이 방장이 됩니다.
   *
   * - `InvalidCapacity`: 최대 인원이 2~4 가 아님
   * - `DepartureAvailableBeforeNow`: 출발 가능 시간이 현재보다 과거
   * - `InvalidDepartureAvailableTime`: 시작이 종료보다 늦거나 24시간 넘게 벌어짐
   * - `TooFarDepartureAvailableTime`: 종료 시간이 2주 뒤보다 멂
   */
  @ApiResults(
    [
      "InvalidCapacity",
      "DepartureAvailableBeforeNow",
      "InvalidDepartureAvailableTime",
      "TooFarDepartureAvailableTime",
    ],
    CreatePotResDto,
  )
  @ApiErrors(400, "Route not found", "Bad Request Exception")
  @Post("/create")
  @UseGuards(UserGuard)
  async createPot(
    @Body() req: CreatePotReqDto,
    @GetUser() userCtx: UserContext,
  ): Promise<CreatePotResDto> {
    return this.potService.createPot(req, userCtx);
  }

  /**
   * 내 팟 목록(해산 포함)
   *
   * @remarks 해산되지 않은 팟은 `pot_list`, 해산된 팟은 `archived_pot_list` 로 옵니다.
   */
  @Get("/me")
  @UseGuards(UserGuard)
  async getMyPot(@GetUser() userCtx: UserContext): Promise<MyPotResDto> {
    return this.potService.getMyPot(userCtx);
  }

  /**
   * 팟 상세(참여자만)
   *
   * @remarks 전체 이벤트를 받지 않아도 지금 상태를 알 수 있습니다. 채팅 내용은 없으니 `/events` 로 조회하세요.
   */
  @ApiErrors(400, "Pot not found", "Validation failed (uuid is expected)")
  @ApiErrors(403, "User not in pot")
  @Get("/:potPk/info")
  @UseGuards(UserGuard)
  async getPotInfo(
    @Param("potPk", ParseUUIDPipe) potPk: string,
    @GetUser() userCtx: UserContext,
  ): Promise<PotInfoDto> {
    return this.potService.getPotInfo(potPk, userCtx);
  }

  /**
   * 팟 요약(참여 전에도 조회 가능)
   *
   * @remarks 입장하기 전에 기본 정보를 보여줄 때 씁니다.
   */
  @ApiErrors(400, "Pot not found", "Validation failed (uuid is expected)")
  @Get("/:potPk/overview")
  @UseGuards(UserGuard)
  async getPotOverview(
    @Param("potPk", ParseUUIDPipe) potPk: string,
  ): Promise<PotOverviewDto> {
    return this.potService.getPotOverview(potPk);
  }

  /**
   * 팟 이벤트 조회(과거 방향)
   *
   * @remarks `starts_from`(없으면 최신)부터 과거로 `limit` 개(기본 20, 최대 50)를 가져와 오래된 것부터 돌려줍니다. 참여하기 전 이벤트도 포함됩니다.
   * 지금 상태는 `/info` 로 알 수 있으므로 전부 받을 필요는 없습니다. 받은 이벤트는 앱에 캐시하고, 위로 스크롤할 때 이어서 조회하세요.
   */
  @ApiErrors(403, "User not in pot")
  @ApiErrors(
    400,
    "Bad Request Exception",
    "Validation failed (uuid is expected)",
  )
  @Get(":potPk/events")
  @UseGuards(UserGuard)
  async getPotEvents(
    @Param("potPk", ParseUUIDPipe) potPk: string,
    @Query() req: PotEventListReqDto,
    @GetUser()
    userCtx: UserContext,
  ): Promise<PotEventListResDto> {
    return this.potService.getPotEvents(potPk, req, userCtx);
  }

  /**
   * 팟 입장. 이미 참여 중이면 OK
   *
   * @remarks - `PotNotExist`: 없는 팟
   * - `PotAlreadyClosed`: 해산된 팟
   * - `PotFull`: 인원이 가득 참
   * - `AfterDepartureConfirmed`: 출발 시간이 확정됨
   */
  @ApiResults([
    "PotNotExist",
    "PotAlreadyClosed",
    "PotFull",
    "AfterDepartureConfirmed",
  ])
  @ApiErrors(400, "Validation failed (uuid is expected)")
  @Post("/:potPk/in")
  @UseGuards(UserGuard)
  async enterPot(
    @Param("potPk", ParseUUIDPipe) potPk: string,
    @GetUser() userCtx: UserContext,
  ): Promise<BaseResultDto> {
    return this.potService.enterPot(potPk, userCtx);
  }

  /**
   * 팟 퇴장
   *
   * @remarks 방장이 나가면 남은 사람에게 방장이 넘어가고, 모두 나가면 팟이 해산됩니다.
   *
   * - `AfterDepartureConfirmed`: 출발 시간이 확정됐고 아직 정산 요청 전
   * - `NotYetPaymentConfirmed`: 내가 정산 대상인데 입금 확인이 안 됨
   * - `NotYetPaymentCompleted`: 내가 결제자인데 다른 사람의 정산이 남음
   * - `UserNotInPot`, `PotNotExist`, `PotAlreadyClosed`
   */
  @ApiResults([
    "PotNotExist",
    "PotAlreadyClosed",
    "UserNotInPot",
    "NotYetPaymentConfirmed",
    "NotYetPaymentCompleted",
    "AfterDepartureConfirmed",
  ])
  @ApiErrors(400, "Validation failed (uuid is expected)")
  @Post("/:potPk/out")
  @UseGuards(UserGuard)
  async leavePot(
    @Param("potPk", ParseUUIDPipe) potPk: string,
    @GetUser() userCtx: UserContext,
  ): Promise<BaseResultDto> {
    return this.potService.leavePot(potPk, userCtx);
  }

  /**
   * 강퇴(방장만)
   *
   * @remarks - `NotAHost`: 방장이 아님
   * - `CannotKickSelf`: 자기 자신
   * - `UserNotInPot`: 참여 중이 아닌 사용자
   * - `AfterDepartureConfirmed`: 출발 시간이 확정됨
   * - `NotYetPaymentConfirmed`: 대상자의 입금 확인이 안 됨
   * - `PotNotExist`, `PotAlreadyClosed`
   */
  @ApiResults([
    "PotNotExist",
    "PotAlreadyClosed",
    "AfterDepartureConfirmed",
    "NotAHost",
    "CannotKickSelf",
    "UserNotInPot",
    "NotYetPaymentConfirmed",
  ])
  @ApiErrors(
    400,
    "Bad Request Exception",
    "Validation failed (uuid is expected)",
  )
  @Post("/:potPk/kick")
  @UseGuards(UserGuard)
  async kickUserFromPot(
    @Param("potPk", ParseUUIDPipe) potPk: string,
    @Body() req: KickUserReqDto,
    @GetUser() userCtx: UserContext,
  ): Promise<BaseResultDto> {
    return this.potService.kickUserFromPot(potPk, req.user_id, userCtx);
  }

  /**
   * 출발 시간 확정(방장만)
   *
   * @remarks - `NotAHost`: 방장이 아님
   * - `AfterDepartureConfirmed`: 이미 확정됨. 다시 바꿀 수 없습니다
   * - `BeforeNow`: 현재보다 이른 시간
   * - `NotInAvailableTimeRange`: 출발 가능 시간 범위 밖
   * - `PotNotExist`, `PotAlreadyClosed`
   */
  @ApiResults([
    "PotNotExist",
    "PotAlreadyClosed",
    "NotAHost",
    "AfterDepartureConfirmed",
    "BeforeNow",
    "NotInAvailableTimeRange",
  ])
  @ApiErrors(
    400,
    "Bad Request Exception",
    "Validation failed (uuid is expected)",
  )
  @Post("/:potPk/departure/confirm")
  @UseGuards(UserGuard)
  async confirmDepartureTime(
    @Param("potPk", ParseUUIDPipe) potPk: string,
    @Body() req: ConfirmDepartureTimeDto,
    @GetUser() userCtx: UserContext,
  ): Promise<BaseResultDto> {
    return this.potService.confirmDepartureTime(potPk, req, userCtx);
  }

  /**
   * 사용자 신고
   *
   * @remarks 신고를 저장하고 운영진 Slack 으로 알립니다. 한 번이라도 같은 팟에 참여한 사용자를 신고할 수 있습니다.
   */
  @ApiResults()
  @ApiErrors(
    400,
    "Pot not found",
    "Report target user not in pot",
    "Bad Request Exception",
    "Validation failed (uuid is expected)",
  )
  @ApiErrors(403, "User not in pot")
  @Post("/:potPk/report")
  @UseGuards(UserGuard)
  async reportUser(
    @Param("potPk", ParseUUIDPipe) potPk: string,
    @Body() req: ReportUserReqDto,
    @GetUser() userCtx: UserContext,
  ): Promise<BaseResultDto> {
    return this.potService.reportUser(potPk, req, userCtx);
  }
}
