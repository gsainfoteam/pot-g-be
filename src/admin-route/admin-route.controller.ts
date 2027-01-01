import {
  Body,
  Controller,
  Get,
  Param,
  ParseUUIDPipe,
  Patch,
  Post,
  UseGuards,
} from "@nestjs/common";
import { ManagerGuard } from "@src/auth/guard/manager.guard";
import { AdminRouteService } from "@src/admin-route/admin-route.service";
import { AdminRouteDto } from "@src/admin-route/dto/admin-route.dto";
import { AdminStopDto } from "@src/admin-route/dto/admin-stop.dto";
import { CreateStopRequestDto } from "@src/admin-route/dto/create-stop.dto";
import { CreateRouteRequestDto } from "@src/admin-route/dto/create-route.dto";
import { UpdateStopRequestDto } from "@src/admin-route/dto/update-stop.dto";
import { UpdateRouteNameRequestDto } from "@src/admin-route/dto/update-route-name.dto";
import { UpdateRouteDelayCheckRequestDto } from "@src/admin-route/dto/update-route-delay-check.dto";
import { UpdateRouteDeletedRequestDto } from "@src/admin-route/dto/update-route-deleted.dto";

@Controller("/api/manager/v1/route")
@UseGuards(ManagerGuard)
export class AdminRouteController {
  constructor(private readonly adminRouteService: AdminRouteService) {}

  @Get()
  async listRoutes(): Promise<AdminRouteDto[]> {
    return this.adminRouteService.listRoutes();
  }

  @Get("/stop")
  async listStops(): Promise<AdminStopDto[]> {
    return this.adminRouteService.listStops();
  }

  @Post()
  async createRoute(
    @Body() req: CreateRouteRequestDto,
  ): Promise<AdminRouteDto[]> {
    return this.adminRouteService.createRoute(req);
  }

  @Post("/stop")
  async createStop(@Body() req: CreateStopRequestDto): Promise<AdminStopDto> {
    return this.adminRouteService.createStop(req);
  }

  @Patch("/stop/:pk")
  async updateStop(
    @Param("pk", ParseUUIDPipe) pk: string,
    @Body() req: UpdateStopRequestDto,
  ): Promise<AdminStopDto> {
    return this.adminRouteService.updateStop(pk, req);
  }

  @Patch("/:pk/delay-check")
  async updateRouteDelayCheck(
    @Param("pk", ParseUUIDPipe) pk: string,
    @Body() req: UpdateRouteDelayCheckRequestDto,
  ): Promise<AdminRouteDto> {
    return this.adminRouteService.updateRouteDelayCheck(pk, req);
  }

  @Patch("/:pk/deleted")
  async updateRouteDeleted(
    @Param("pk", ParseUUIDPipe) pk: string,
    @Body() req: UpdateRouteDeletedRequestDto,
  ): Promise<AdminRouteDto> {
    return this.adminRouteService.updateRouteDeleted(pk, req);
  }

  @Patch("/:pk")
  async updateRouteName(
    @Param("pk", ParseUUIDPipe) pk: string,
    @Body() req: UpdateRouteNameRequestDto,
  ): Promise<AdminRouteDto> {
    return this.adminRouteService.updateRouteName(pk, req);
  }
}
