import { PotDto } from "@src/discovery/dto/pot.dto";
import { PaginationDto } from "@src/global/dto/pagination.dto";

export class PotPageDto extends PaginationDto<PotDto> {
  declare list: PotDto[];
}
