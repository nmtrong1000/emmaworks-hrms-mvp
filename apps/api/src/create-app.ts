import { INestApplication } from '@nestjs/common';
import { NestFactory } from '@nestjs/core';
import { AppModule } from './app.module';
import { JsonLogger } from './common/logging/json-logger';

export async function createApp(): Promise<INestApplication> {
  const app = await NestFactory.create(AppModule, { logger: new JsonLogger('warn') });
  app.useLogger(app.get(JsonLogger));
  return app;
}
