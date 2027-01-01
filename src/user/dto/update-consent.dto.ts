import { IsArray, IsOptional, IsString } from "class-validator";
import { ApiPropertyOptional } from "@nestjs/swagger";

export class UpdateConsentDto {
  /**
   * 필수 약관 이름. 버전을 포함해서 보내세요
   * @example ["terms-of-service-v1.0"]
   */
  @ApiPropertyOptional({ type: [String] })
  @IsOptional()
  @IsArray()
  @IsString({ each: true })
  required_terms?: string[];
  /**
   * 선택 약관 이름
   * @example ["marketing-v1.0"]
   */
  @ApiPropertyOptional({ type: [String] })
  @IsOptional()
  @IsArray()
  @IsString({ each: true })
  optional_terms?: string[];
}
