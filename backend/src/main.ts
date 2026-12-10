import 'dotenv/config';
import * as fs from 'fs';
import * as path from 'path';
import { Logger, ValidationError, ValidationPipe } from '@nestjs/common';
import { NestFactory } from '@nestjs/core';
import { NestExpressApplication } from '@nestjs/platform-express';
import { DocumentBuilder, SwaggerModule } from '@nestjs/swagger';
import { AppModule } from './app.module';
import { appConfig } from './config/app.config';
import { AllExceptionsFilter } from './common/filters/all-exceptions.filter';
import { AppException } from './common/exceptions/app.exception';

function firstValidationMessage(errors: ValidationError[]): string {
  for (const error of errors) {
    if (error.constraints) return Object.values(error.constraints)[0];
    if (error.children?.length) {
      const nested = firstValidationMessage(error.children);
      if (nested) return nested;
    }
  }
  return 'Invalid request';
}

async function bootstrap() {
  void appConfig.jwtSecret;
  void appConfig.adminEmail;
  void appConfig.adminPassword;
  void appConfig.otpStaticCode;

  const app = await NestFactory.create<NestExpressApplication>(AppModule);
  app.enableCors({ origin: appConfig.corsOrigins, credentials: true });
  app.setGlobalPrefix('api/v1');
  app.useGlobalFilters(new AllExceptionsFilter());
  app.useGlobalPipes(
    new ValidationPipe({
      whitelist: true,
      transform: true,
      exceptionFactory: (errors) => new AppException(firstValidationMessage(errors), 'VALIDATION_ERROR'),
    }),
  );
  app.enableShutdownHooks();

  const uploadsDir = path.join(process.cwd(), 'uploads');
  if (!fs.existsSync(uploadsDir)) fs.mkdirSync(uploadsDir, { recursive: true });
  app.useStaticAssets(uploadsDir, { prefix: '/uploads/' });

  const swagger = new DocumentBuilder()
    .setTitle('Lunch Box Vizag API')
    .setDescription('Customer app, delivery partner app and admin panel API (MySQL + TypeORM).')
    .setVersion('2.0')
    .addBearerAuth()
    .build();
  SwaggerModule.setup('api/docs', app, SwaggerModule.createDocument(app, swagger));

  await app.listen(appConfig.port, '0.0.0.0');
  const logger = new Logger('Bootstrap');
  logger.log(`API ready on http://localhost:${appConfig.port}/api/v1`);
  logger.log(`Swagger docs on http://localhost:${appConfig.port}/api/docs`);
}

bootstrap().catch((error) => {
  new Logger('Bootstrap').error(error instanceof Error ? error.message : error);
  process.exit(1);
});
