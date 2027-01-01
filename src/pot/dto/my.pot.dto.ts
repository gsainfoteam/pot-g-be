import { PotDetailDto } from "@src/pot/dto/pot.detail.dto";

export class MyPotResDto {
  /** 해산되지 않은 팟 */
  pot_list: PotDetailDto[];
  /** 해산된 팟 */
  archived_pot_list: PotDetailDto[];
}
