import { IsBoolean } from "class-validator";

export class UpdateRouteDelayCheckRequestDto {
  @IsBoolean()
  delay_check_enabled: boolean;
}
