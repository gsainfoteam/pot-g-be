import { applyDecorators, Type } from "@nestjs/common";
import {
  ApiBearerAuth,
  ApiExtraModels,
  ApiResponse,
  getSchemaPath,
} from "@nestjs/swagger";
import { BaseResultDto } from "@src/global/dto/base-result.dto";
import { ErrorResponseDto } from "@src/global/dto/error-response.dto";

type ResultCode = Exclude<keyof typeof BaseResultDto, "prototype">;

/** HTTP 201 로 내려가는 업무 결과 코드. 실패도 201 입니다. */
export const ApiResults = (
  codes: ResultCode[] = [],
  model: Type = BaseResultDto,
) =>
  applyDecorators(
    ApiExtraModels(model),
    ApiResponse({
      status: 201,
      description: "`result` 가 `OK` 가 아니면 실패입니다.",
      schema: {
        allOf: [
          { $ref: getSchemaPath(model) },
          {
            type: "object",
            properties: {
              result: {
                type: "string",
                enum: ["OK", ...codes].map((c) => BaseResultDto[c].result),
              },
            },
          },
        ],
      },
    }),
  );

export const ApiErrors = (status: number, ...messages: string[]) =>
  applyDecorators(
    ApiResponse({
      status,
      type: ErrorResponseDto,
      example: { statusCode: status, message: messages[0] },
      description: messages.map((m) => `- \`${m}\``).join("\n"),
    }),
  );

export const ApiUserAuth = () =>
  applyDecorators(
    ApiBearerAuth(),
    ApiErrors(401, "Token expired", "Invalid token", "Authentication failed"),
  );
