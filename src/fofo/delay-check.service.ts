import { Injectable, InternalServerErrorException } from "@nestjs/common";
import { addMinutes } from "date-fns";
import { FofoChatMsgRepository } from "@src/database/repository/fofo-chat-msg.repository";
import { FofoChatReservationRepository } from "@src/database/repository/fofo-chat-reservation.repository";
import { RouteRepository } from "@src/database/repository/route.repository";
import { TxType } from "@src/global/types/tx.types";
import { Pot } from "@src/pot/model/pot";

@Injectable()
export class DelayCheckService {
  constructor(
    private readonly fofoChatMsgRepository: FofoChatMsgRepository,
    private readonly reservationRepository: FofoChatReservationRepository,
    private readonly routeRepository: RouteRepository,
  ) {}

  async reserveIfEligible(pot: Pot, departureTime: Date, tx: TxType) {
    const route = await this.routeRepository.findByPk(pot.routePk, tx);
    if (!route?.delayCheckEnabled) {
      return;
    }

    if (!route.fromStop) {
      throw new InternalServerErrorException(
        "Delay check departure stop was not found",
      );
    }

    const policy = await this.fofoChatMsgRepository.findByType(
      "fofo-delay-check-request-v1",
      tx,
    );

    if (!policy || policy.offsetMinutes === null) {
      throw new InternalServerErrorException(
        "Delay check message policy is not initialized",
      );
    }

    if (!policy.enabled) {
      return;
    }

    const now = new Date();

    const scheduledAt = addMinutes(departureTime, policy.offsetMinutes);

    const sendAfter = scheduledAt > now ? scheduledAt : now;

    await this.reservationRepository.deleteByPotFkAndType(
      pot.pk,
      "fofo-delay-check-request-v1",
      tx,
    );

    return this.reservationRepository.insert(
      {
        potFk: pot.pk,
        fofoChatMsgType: "fofo-delay-check-request-v1",
        sendAfter,
        createdAt: now,
        updatedAt: now,
        formatArguments: {
          stationName: route.fromStop.nameKor,
          departureTime: departureTime.toISOString(),
        },
      },
      tx,
    );
  }
}
