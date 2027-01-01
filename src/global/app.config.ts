import { INestApplication, ValidationPipe } from "@nestjs/common";
import { WsAdapter } from "@nestjs/platform-ws";
import { SlackService } from "nestjs-slack";
import { MetricsInterceptor } from "@gsainfoteam/nest-observability";
import { customMessageParser } from "@src/websocket/websocket.utils";
import { WsExceptionFilter } from "./filters/ws-exception.filter";
import { AllExceptionsFilter } from "./filters/all-exception.filter";

// main.ts 와 e2e 테스트가 같은 전역 설정을 쓰도록 분리
export function configureApp(app: INestApplication) {
  app.useGlobalPipes(
    new ValidationPipe({
      transform: true,
      transformOptions: {
        enableImplicitConversion: false, // 암시적 타입 변환 비활성화
      },
    }),
  );

  app.useGlobalInterceptors(new MetricsInterceptor());
  app.useGlobalFilters(
    new WsExceptionFilter(),
    new AllExceptionsFilter(app.get(SlackService)),
  );

  const wsAdapter = new WsAdapter(app);
  wsAdapter.setMessageParser(customMessageParser);
  app.useWebSocketAdapter(wsAdapter);
}
