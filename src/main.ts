import { NestFactory } from "@nestjs/core";
import { AppModule } from "./app.module";
import { Logger } from "@nestjs/common";
import { setupDocs } from "@src/docs/setup-docs";
import { configureApp } from "@src/global/app.config";
import { initializeMetrics } from "@gsainfoteam/nest-observability";

async function bootstrap() {
  const app = await NestFactory.create(AppModule);
  app.enableShutdownHooks();

  configureApp(app);

  setupDocs(app);

  await app.listen(3000);
}

const bootstrapWithOTEL = async () => {
  const logger = new Logger("Bootstrap");
  try {
    const serviceName = process.env.OTEL_SERVICE_NAME ?? "potg-be";
    initializeMetrics(serviceName);
    await bootstrap();
  } catch (error) {
    logger.error("Failed to bootstrap application", error);
    process.exit(1);
  }
};

void bootstrapWithOTEL();
