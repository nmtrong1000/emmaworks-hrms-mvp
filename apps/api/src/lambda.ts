import serverlessExpress from '@codegenie/serverless-express';
import type { APIGatewayProxyEventV2, APIGatewayProxyResultV2, Context, Handler } from 'aws-lambda';
import type { Application } from 'express';
import { createApp } from './create-app';

type ProxyHandler = Handler<APIGatewayProxyEventV2, APIGatewayProxyResultV2>;

// Created once per Lambda instance, outside the handler, and reused by every request.
const handlerPromise: Promise<ProxyHandler> = createApp().then(async (app) => {
  await app.init();
  // Nest types the HTTP adapter's instance as any; with @nestjs/platform-express it is the Express app.
  // eslint-disable-next-line @typescript-eslint/no-unsafe-assignment
  const expressApp: Application = app.getHttpAdapter().getInstance();
  return serverlessExpress<APIGatewayProxyEventV2, APIGatewayProxyResultV2>({ app: expressApp });
});

export async function handler(
  event: APIGatewayProxyEventV2,
  context: Context,
): Promise<APIGatewayProxyResultV2 | undefined> {
  const proxy = await handlerPromise;
  const result = await proxy(event, context, () => undefined);
  return result ?? undefined;
}
