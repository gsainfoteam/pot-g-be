import { Injectable, UnauthorizedException } from "@nestjs/common";
import { AuthGuard } from "@nestjs/passport";

@Injectable()
export class UserGuard extends AuthGuard("user-jwt") {
  // oxlint-disable-next-line no-unused-vars
  handleRequest(err: any, user: any, info: any, _) {
    if (err || !user) {
      console.log(`Authentication failed:`, {
        error: err?.message,
        info: info?.message || info,
        user: user,
      });

      if (info?.name === "TokenExpiredError") {
        throw new UnauthorizedException("Token expired");
      }
      if (info?.name === "JsonWebTokenError") {
        throw new UnauthorizedException("Invalid token");
      }
      if (info?.name === "NotBeforeError") {
        throw new UnauthorizedException("Token not active");
      }

      throw new UnauthorizedException("Authentication failed");
    }

    return user;
  }
}
