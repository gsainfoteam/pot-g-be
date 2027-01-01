import { Injectable } from "@nestjs/common";
import { randomUUID } from "node:crypto";
import { eq } from "drizzle-orm";
import { DatabaseService } from "@src/database/database.service";
import { RouteEntity } from "@src/database/entity/route.entity";
import { route } from "@drizzle-schema/route";
import { PotgDBError } from "@src/global/exceptions/potg-db.error";
import { TxType } from "@src/global/types/tx.types";

export type RouteUpdate = Partial<
  Pick<
    RouteEntity,
    "shortNameKor" | "shortNameEng" | "isDeleted" | "delayCheckEnabled"
  >
>;

@Injectable()
export class RouteAdminRepository {
  constructor(private readonly dbService: DatabaseService) {}

  async findByPk(pk: string) {
    const [result] = await this.dbService.db
      .select()
      .from(route)
      .where(eq(route.pk, pk));
    return result ?? null;
  }

  async insert(routeEntity: RouteEntity, tx: TxType): Promise<RouteEntity> {
    const result = await tx
      .insert(route)
      .values({
        pk: routeEntity.pk || randomUUID(),
        fromStopFk: routeEntity.fromStopFk,
        toStopFk: routeEntity.toStopFk,
        shortNameKor: routeEntity.shortNameKor,
        shortNameEng: routeEntity.shortNameEng,
      })
      .returning();

    if (result.length === 0) {
      throw new PotgDBError("Failed to insert route");
    }

    return result[0];
  }

  async update(
    pk: string,
    changes: RouteUpdate,
    tx: TxType,
  ): Promise<RouteEntity> {
    const [updated] = await tx
      .update(route)
      .set({ ...changes, updatedAt: new Date() })
      .where(eq(route.pk, pk))
      .returning();

    if (!updated) {
      throw new PotgDBError("Failed to update route");
    }

    return updated;
  }
}
