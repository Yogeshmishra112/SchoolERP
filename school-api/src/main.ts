import { json, type NextFunction, type Request, type Response } from 'express';
import 'reflect-metadata';
import { BadRequestException, ConsoleLogger, Logger, StandardSchemaValidationPipe } from '@nestjs/common';
import { NestFactory } from '@nestjs/core';
import type { NestExpressApplication } from '@nestjs/platform-express';
import { DocumentBuilder, SwaggerModule } from '@nestjs/swagger';
import compression from 'compression';
import cookieParser from 'cookie-parser';
import helmet from 'helmet';
import { env, isProd, logJson } from './config/env.js';
import { AppModule } from './app.module.js';
import { AllExceptionsFilter } from './common/errors/all-exceptions.filter.js';

async function bootstrap() {
  const app = await NestFactory.create<NestExpressApplication>(AppModule, {
    bufferLogs: false,
    bodyParser: false,
    logger: new ConsoleLogger({ json: logJson, colors: !logJson, logLevels: isProd ? ['log', 'warn', 'error', 'fatal'] : undefined }),
  });

  app.set('trust proxy', env.TRUST_PROXY ? 1 : false);
  app.disable('x-powered-by');
  // Attachments (PDF/images up to 2 MB) arrive base64-encoded; every other route keeps the 1 MB cap.
  app.use('/api/v1/attachments', json({ limit: '3mb' }));
  app.useBodyParser('json', { limit: '1mb' });
  app.useBodyParser('urlencoded', { limit: '100kb', extended: false });
  app.use(
    helmet({
      contentSecurityPolicy: { directives: { defaultSrc: ["'none'"], frameAncestors: ["'none'"] } },
      crossOriginResourcePolicy: { policy: 'same-site' },
      hsts: isProd,
    }),
  );
  app.use(compression());
  // Slow and failed requests are logged with their request id, so a complaint can be matched to a log line.
  const access = new Logger('HTTP');
  app.use((req: Request, res: Response, next: NextFunction) => {
    const started = performance.now();
    res.on('finish', () => {
      const ms = Math.round(performance.now() - started);
      const slow = env.SLOW_REQUEST_MS > 0 && ms >= env.SLOW_REQUEST_MS;
      if (!slow && res.statusCode < 500) return;
      const line = { method: req.method, path: req.originalUrl.split('?')[0], status: res.statusCode, ms, requestId: res.getHeader('x-request-id') };
      if (res.statusCode >= 500) access.error(line);
      else access.warn({ ...line, slow: true });
    });
    next();
  });
  app.use(cookieParser());
  app.enableCors({
    origin: (origin, cb) => cb(null, !origin || env.CORS_ORIGINS.includes(origin)),
    credentials: true,
    methods: ['GET', 'POST', 'PUT', 'PATCH', 'DELETE'],
    allowedHeaders: ['Authorization', 'Content-Type', 'X-Session-Id', 'X-Requested-With', 'X-Request-Id'],
    exposedHeaders: ['X-Request-Id'],
    maxAge: 600,
  });

  app.setGlobalPrefix('api/v1');
  // Validation errors are {path, message} pairs so the UI can mark the exact field.
  app.useGlobalPipes(
    new StandardSchemaValidationPipe({
      exceptionFactory: (issues) =>
        new BadRequestException(
          issues.slice(0, 50).map((i) => ({
            path: (i.path ?? []).map((p) => (typeof p === 'object' ? String(p.key) : String(p))).join('.'),
            message: i.message,
          })),
        ),
    }),
  );
  app.useGlobalFilters(new AllExceptionsFilter());
  app.enableShutdownHooks();

  if (env.SWAGGER && !isProd) {
    const doc = SwaggerModule.createDocument(
      app,
      new DocumentBuilder().setTitle('SchoolERP API').setVersion('1').addBearerAuth().build(),
    );
    SwaggerModule.setup('api/docs', app, doc);
  }

  // Behind a load balancer or reverse proxy, keep idle connections open longer than it does (avoids random 502s).
  const server = app.getHttpServer();
  server.keepAliveTimeout = 65_000;
  server.headersTimeout = 66_000;

  await app.listen(env.PORT);
  new Logger('Bootstrap').log(`SchoolERP API on http://localhost:${env.PORT}/api/v1 (${env.NODE_ENV})`);
}

await bootstrap();
