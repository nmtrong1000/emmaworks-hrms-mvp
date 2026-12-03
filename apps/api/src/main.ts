import { SwaggerModule } from '@nestjs/swagger';
import { APP_CONFIG, AppConfig } from './common/config/app-config';
import { JsonLogger } from './common/logging/json-logger';
import { createApp } from './create-app';
import { buildOpenApiDocument } from './openapi';

/** Runs the API locally as a normal server, with Swagger UI at /docs. */
async function bootstrap(): Promise<void> {
  const app = await createApp();
  const config = app.get<AppConfig>(APP_CONFIG);
  if (config.webOrigin !== null) {
    app.enableCors({ origin: config.webOrigin });
  }
  SwaggerModule.setup('docs', app, buildOpenApiDocument(app));
  await app.listen(config.port);
  app.get(JsonLogger).writeLogEntry('info', {
    module: 'app',
    event: 'app.started',
    message: 'API listening',
    fields: { port: config.port },
  });
}

void bootstrap();
