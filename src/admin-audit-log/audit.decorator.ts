import { applyDecorators, SetMetadata, UseInterceptors } from "@nestjs/common";
import {
  AUDIT_METADATA,
  AuditInterceptor,
  AuditMetadata,
} from "./audit.interceptor";

export function Audit(
  action: AuditMetadata["action"],
  targetType: AuditMetadata["targetType"],
) {
  return applyDecorators(
    SetMetadata(AUDIT_METADATA, { action, targetType } satisfies AuditMetadata),
    UseInterceptors(AuditInterceptor),
  );
}
