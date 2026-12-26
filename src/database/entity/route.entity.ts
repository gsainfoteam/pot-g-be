import { StopsEntity } from "@src/database/entity/stops.entity";

export class RouteEntity {
  pk?: string;
  fromStopFk?: string;
  fromStop?: StopsEntity;
  toStopFk?: string;
  toStop?: StopsEntity;
  shortNameKor: string;
  shortNameEng: string;
  isDeleted?: boolean;
  delayCheckEnabled?: boolean;
  createdAt?: Date;
  updatedAt?: Date;
}
