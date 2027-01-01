import { ApiTags } from "@nestjs/swagger";
import { Controller, Get } from "@nestjs/common";
import { AppVersionService } from "@src/app-version/app-version.service";
import { VersionDto } from "@src/app-version/dto/version.dto";

@ApiTags("version")
@Controller("/api/v1/version")
export class AppVersionController {
  constructor(private readonly appVersionService: AppVersionService) {}

  /**
   * 앱 최소·최신 버전
   *
   * @remarks `*_min_version` 보다 낮으면 강제 업데이트, `*_latest_version` 보다 낮으면 선택 업데이트를 안내하세요.
   */
  @Get()
  async getVersion(): Promise<VersionDto> {
    return this.appVersionService.getVersion();
  }
}
