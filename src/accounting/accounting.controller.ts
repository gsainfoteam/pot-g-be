import { ApiTags } from "@nestjs/swagger";
import {
  ApiErrors,
  ApiResults,
  ApiUserAuth,
} from "@src/global/decorator/api-docs.decorator";
import {
  Body,
  Controller,
  Get,
  Param,
  ParseUUIDPipe,
  Post,
  UseGuards,
} from "@nestjs/common";
import { BankDto } from "@src/accounting/dto/bank.dto";
import { AccountingService } from "@src/accounting/accounting.service";
import { ChangeAccountingRequestDto } from "@src/accounting/dto/change-accounting.dto";
import { AccountingDto } from "@src/user/dto/accounting.dto";
import { GetUser } from "@src/global/decorator/get-user.decorator";
import { UserContext } from "@src/auth/context/user-context.entity";
import { UserGuard } from "@src/auth/guard/user.guard";
import { RequestAccountingRequestDto } from "@src/accounting/dto/request-accounting.dto";
import { BaseResultDto } from "@src/global/dto/base-result.dto";
import { ConfirmAccountingRequestDto } from "@src/accounting/dto/confirm-accounting.dto";

@ApiTags("accounting")
@ApiUserAuth()
@Controller("/api/v1/accounting")
export class AccountingController {
  constructor(private readonly accountingService: AccountingService) {}

  /**
   * 내 정산 계좌 설정
   *
   * @remarks 처음이면 등록하고, 있으면 바꿉니다. 계좌번호는 `-` 없이 보냅니다.
   */
  @ApiErrors(
    400,
    "Invalid bank_pk",
    "Invalid account format",
    "Bad Request Exception",
  )
  @Post("/me")
  @UseGuards(UserGuard)
  async changeAccounting(
    @Body() req: ChangeAccountingRequestDto,
    @GetUser() userCtx: UserContext,
  ): Promise<AccountingDto> {
    return await this.accountingService.changeAccounting(req, userCtx);
  }

  /**
   * 은행 목록
   *
   * @remarks 로고는 S3 이미지 URL 입니다.
   */
  @Get("/bank")
  @UseGuards(UserGuard)
  async getBanks(): Promise<BankDto[]> {
    return this.accountingService.getBanks();
  }

  /**
   * 정산 요청. 출발 10분 후부터 가능
   *
   * @remarks 요청한 사람이 결제자가 됩니다. `requested_user` 에는 본인을 넣지 않습니다. 총액이 0원이거나 대상자가 없으면 바로 정산 완료됩니다.
   *
   * - `AlreadyRequested`: 이미 정산 요청된 팟
   * - `AccountInfoNotSet`: `use_exist_info` 인데 저장된 계좌가 없음
   * - `CostCannotBeNegative`: 음수 금액
   * - `CostPerUserMismatch`: `total_cost` 와 `cost_per_user × 인원(본인 포함)` 이 5000원 이상 차이
   * - `BeforeDeparture`: 출발 시간 10분 후 이전
   * - `UserNotInPot`: 요청자가 참여자가 아님
   * - `PotNotExist`, `PotAlreadyClosed`
   */
  @ApiResults([
    "CostPerUserMismatch",
    "CostCannotBeNegative",
    "PotNotExist",
    "AlreadyRequested",
    "AccountInfoNotSet",
    "PotAlreadyClosed",
    "UserNotInPot",
    "BeforeDeparture",
  ])
  @ApiErrors(
    400,
    "Invalid bank_pk",
    "Invalid account format",
    "Bad Request Exception",
    "Validation failed (uuid is expected)",
  )
  @ApiErrors(
    500,
    "An unexpected error occurred. (출발 시간 미확정, 또는 requested_user 에 참여자가 아닌 사용자)",
  )
  @Post("/pot/:potPk/request")
  @UseGuards(UserGuard)
  async requestAccounting(
    @Param("potPk", ParseUUIDPipe) potPk: string,
    @Body() req: RequestAccountingRequestDto,
    @GetUser() userCtx: UserContext,
  ): Promise<BaseResultDto> {
    return this.accountingService.requestAccounting(potPk, req, userCtx);
  }

  /**
   * 정산 확인(정산 요청자만)
   *
   * @remarks 결제자가 대상자별 입금 여부를 갱신합니다. 전원이 완료되면 안내 메시지가 가고 팟 자동 해산이 예약됩니다.
   *
   * - `NotYetRequested`: 정산 요청 전
   * - `NotAccountingRequester`: 결제자가 아님
   * - `BeforeDeparture`, `PotNotExist`, `PotAlreadyClosed`
   */
  @ApiResults([
    "PotNotExist",
    "NotYetRequested",
    "NotAccountingRequester",
    "PotAlreadyClosed",
    "BeforeDeparture",
  ])
  @ApiErrors(
    400,
    "Bad Request Exception",
    "Validation failed (uuid is expected)",
  )
  @Post("/pot/:potPk/confirm")
  @UseGuards(UserGuard)
  async confirmAccounting(
    @Param("potPk", ParseUUIDPipe) potPk: string,
    @Body() req: ConfirmAccountingRequestDto,
    @GetUser() userCtx: UserContext,
  ): Promise<BaseResultDto> {
    return this.accountingService.confirmAccounting(potPk, req, userCtx);
  }
}
