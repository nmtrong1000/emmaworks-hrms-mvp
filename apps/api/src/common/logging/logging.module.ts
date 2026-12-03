import { Global, Module } from '@nestjs/common';
import { APP_CONFIG, AppConfig } from '@api/common/config/app-config';
import { JsonLogger } from './json-logger';

@Global()
@Module({
  providers: [
    {
      provide: JsonLogger,
      inject: [APP_CONFIG],
      useFactory: (config: AppConfig) => new JsonLogger(config.logLevel),
    },
  ],
  exports: [JsonLogger],
})
export class LoggingModule {}
