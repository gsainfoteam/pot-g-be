// @nestjs/terminus 12 는 ESM 전용(import.meta)이라 jest 가 불러오지 못함.
// health 는 e2e 대상이 아니므로 AppModule 이 뜰 만큼만 대신함
export class TerminusModule {
  static forRoot() {
    return {
      module: TerminusModule,
      global: true,
      providers: [
        HealthCheckService,
        HealthIndicatorService,
        MemoryHealthIndicator,
      ],
      exports: [
        HealthCheckService,
        HealthIndicatorService,
        MemoryHealthIndicator,
      ],
    };
  }
}
export class HealthCheckService {}
export class HealthIndicatorService {}
export class MemoryHealthIndicator {}
export const HealthCheck = (): MethodDecorator => () => undefined;
