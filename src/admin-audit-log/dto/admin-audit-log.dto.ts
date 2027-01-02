import { ApiProperty, ApiPropertyOptional } from "@nestjs/swagger";
import { Type } from "class-transformer";
import {
  IsIn,
  IsInt,
  IsOptional,
  IsString,
  Max,
  MaxLength,
  Min,
} from "class-validator";
import {
  adminAuditLogAction,
  adminAuditLogResult,
  adminAuditLogTargetType,
} from "@drizzle-schema/admin-audit-log";

type AuditAction = (typeof adminAuditLogAction.enumValues)[number];
type AuditTarget = (typeof adminAuditLogTargetType.enumValues)[number];

export class AdminAuditLogListReqDto {
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(0)
  @Max(Math.floor(Number.MAX_SAFE_INTEGER / 100))
  page: number = 0;

  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(100)
  size: number = 10;

  @ApiPropertyOptional({ enum: adminAuditLogAction.enumValues })
  @IsOptional()
  @IsIn(adminAuditLogAction.enumValues)
  action?: AuditAction;

  @IsOptional()
  @IsString()
  @MaxLength(64)
  admin_email?: string;

  @ApiPropertyOptional({ enum: adminAuditLogTargetType.enumValues })
  @IsOptional()
  @IsIn(adminAuditLogTargetType.enumValues)
  target_type?: AuditTarget;

  @IsOptional()
  @IsString()
  @MaxLength(64)
  target_id?: string;
}

export class AdminAuditLogItemDto {
  pk: string;
  admin_email: string;

  @ApiProperty({ enum: adminAuditLogAction.enumValues })
  action: AuditAction;

  @ApiProperty({ enum: adminAuditLogTargetType.enumValues, nullable: true })
  target_type: AuditTarget | null;

  @ApiProperty({ type: String, nullable: true })
  target_id: string | null;

  @ApiProperty({ type: "object", additionalProperties: true, nullable: true })
  before: unknown;

  @ApiProperty({
    oneOf: [
      { type: "object", additionalProperties: true, nullable: true },
      { type: "array", items: { type: "object", additionalProperties: true } },
    ],
  })
  after: unknown;

  @ApiProperty({ enum: adminAuditLogResult.enumValues })
  result: (typeof adminAuditLogResult.enumValues)[number];

  @ApiProperty({ type: String, nullable: true })
  ip: string | null;

  created_at: Date;
}

export class AdminAuditLogListResDto {
  items: AdminAuditLogItemDto[];
  total: number;
  page: number;
  size: number;
}
