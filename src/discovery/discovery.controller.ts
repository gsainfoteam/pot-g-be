import { ApiErrors } from "@src/global/decorator/api-docs.decorator";
import { ApiTags } from "@nestjs/swagger";
import { Controller, Get, Query } from "@nestjs/common";
import { PotGDiscoveryService } from "@src/discovery/discovery.service";
import { RouteDto } from "@src/discovery/dto/route.dto";
import { StopDto } from "@src/discovery/dto/stop.dto";
import { PotPageDto } from "@src/discovery/dto/pot-page.dto";
import { PotSearchDto } from "@src/discovery/dto/pot-search.dto";

@ApiTags("discovery")
@Controller("/api/v1/discovery")
export class DiscoveryController {
  constructor(private readonly discoveryService: PotGDiscoveryService) {}

  /**
   * 팟 검색
   *
   * @remarks 로그인 없이 쓸 수 있습니다. 해산되지 않았고 출발 시간이 아직 확정되지 않은 팟을 출발 가능 시작 시간 순으로 돌려줍니다.
   */
  @ApiErrors(400, "Bad Request Exception")
  @Get("/list")
  async searchPotList(@Query() req: PotSearchDto): Promise<PotPageDto> {
    return await this.discoveryService.searchPotList(req);
  }

  /** 노선 목록 */
  @Get("/route")
  async getRoutes(): Promise<RouteDto[]> {
    return await this.discoveryService.getRoutes();
  }

  /** 정류장 목록 */
  @Get("/stop")
  async getStops(): Promise<StopDto[]> {
    return this.discoveryService.getStops();
  }
}
