import { ForbiddenException, Injectable, Logger } from "@nestjs/common";
import { JwtService } from "@nestjs/jwt";
import { KeyPairService } from "@src/keypair/key-pair.service";
import { StringValue } from "ms";
import { ManagerAccessTokenJwtPayload } from "@src/auth/jwt/manager-jwt.payload";
import { AdminAccountRole } from "@src/admin-database/entity/admin-account.entity";
import { InfoteamIdpService } from "@lib/infoteam-idp";
import { AdminAccountRepository } from "@src/admin-database/repository/admin-account.repository";
import { AdminAuditLogService } from "@src/admin-audit-log/admin-audit-log.service";
import { Trace } from "@gsainfoteam/nest-observability";

@Trace()
@Injectable()
export class ManagerAuthService {
  private readonly logger = new Logger(ManagerAuthService.name);
  private readonly accessTokenExpiresIn: StringValue = "1d";

  constructor(
    private readonly jwtService: JwtService,
    private readonly keyPairService: KeyPairService,
    private readonly infoteamIdpService: InfoteamIdpService,
    private readonly adminAccountRepository: AdminAccountRepository,
    private readonly auditLogs: AdminAuditLogService,
  ) {}

  async login(
    code: string,
    redirectUri: string,
    codeVerifier: string,
    ip: string,
  ) {
    const idpAccessToken =
      await this.infoteamIdpService.exchangeAuthorizationCode(
        code,
        redirectUri,
        codeVerifier,
      );
    const { email: idpEmail } =
      await this.infoteamIdpService.validateAccessToken(idpAccessToken);
    const email = idpEmail.trim().toLowerCase();

    let result: "success" | "failure" = "failure";
    try {
      const adminAccount = await this.adminAccountRepository.findByEmail(email);
      if (!adminAccount) {
        throw new ForbiddenException(
          "This account is not allowed as a manager.",
        );
      }

      const token = await this.createNewJwtToken(email, adminAccount.role);
      result = "success";
      return token;
    } finally {
      await this.auditLogs.record({
        adminEmail: email,
        action: "login",
        targetType: null,
        targetId: null,
        before: null,
        after: null,
        result,
        ip: ip ?? null,
      });
    }
  }

  async createNewJwtToken(email: string, role: AdminAccountRole) {
    if (!email.endsWith("@gm.gist.ac.kr")) {
      throw new ForbiddenException();
    }
    const payload: ManagerAccessTokenJwtPayload = {
      email: email,
      role: role,
    };

    const { privateKey } = await this.keyPairService.getKeyPair();

    const accessToken = this.jwtService.sign(payload, {
      issuer: "PotG-Manager",
      algorithm: "RS256",
      privateKey: privateKey,
      expiresIn: this.accessTokenExpiresIn,
    });

    return {
      accessToken,
    };
  }
}
