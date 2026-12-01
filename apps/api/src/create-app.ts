import { INestApplication } from '@nestjs/common';
import { NestFactory } from '@nestjs/core';
import { AppModule } from './app.module';
import { JsonLogger } from './common/logging/json-logger';

/** Builds the Nest app the same way for the local server, Lambda and tests. */
export async function createApp(): Promise<INestApplication> {
  const app = await NestFactory.create(AppModule, { logger: new JsonLogger('warn') });
  app.useLogger(app.get(JsonLogger));
  return app;
}
