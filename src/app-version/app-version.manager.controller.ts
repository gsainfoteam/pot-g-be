import { Audit } from "@src/admin-audit-log/audit.decorator";
import { ApiExcludeController } from "@nestjs/swagger";
import { Body, Controller, Get, Patch, UseGuards } from "@nestjs/common";
import { AppVersionService } from "@src/app-version/app-version.service";
import { VersionDto } from "@src/app-version/dto/version.dto";
import { VersionUpdateDto } from "@src/app-version/dto/version.update.dto";
import { ManagerGuard } from "@src/auth/guard/manager.guard";

@ApiExcludeController()
@Controller("/api/manager/v1/version")
@UseGuards(ManagerGuard)
export class AppVersionManagerController {
  constructor(private readonly appVersionService: AppVersionService) {}

  @Get()
  async getVersion(): Promise<VersionDto> {
    return this.appVersionService.getVersion();
  }

  @Patch()
  @Audit("app_version_update", "app_version")
  async updateVersion(@Body() req: VersionUpdateDto): Promise<VersionDto> {
    return this.appVersionService.updateVersion(req);
  }
}
