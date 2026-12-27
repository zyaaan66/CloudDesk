process.env.TZ = 'UTC';

import type { IncomingMessage, ServerResponse } from 'node:http';
import { NestFactory } from '@nestjs/core';
import { AppModule } from '../src/app.module.js';
import { configureApp } from '../src/app.setup.js';

type RequestHandler = (req: IncomingMessage, res: ServerResponse) => void;

let cachedHandler: Promise<RequestHandler> | null = null;

async function getHandler(): Promise<RequestHandler> {
  const app = await NestFactory.create(AppModule);
  configureApp(app);
  await app.init();
  return app.getHttpAdapter().getInstance() as RequestHandler;
}

export default async function handler(
  req: IncomingMessage,
  res: ServerResponse,
): Promise<void> {
  if (!cachedHandler) {
    cachedHandler = getHandler().catch((err) => {
      cachedHandler = null;
      throw err;
    });
  }
  const expressHandler = await cachedHandler;
  expressHandler(req, res);
}
