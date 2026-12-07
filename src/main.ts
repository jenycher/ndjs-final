import { ValidationPipe } from '@nestjs/common';
import { NestFactory } from '@nestjs/core';
import { NestExpressApplication } from '@nestjs/platform-express';
import { AppModule } from './app.module';

async function bootstrap() {
  const app = await NestFactory.create<NestExpressApplication>(AppModule);
  // Глобальная валидация DTO: поля сверх описанных в DTO отбрасываются, типы преобразуются
  app.useGlobalPipes(
    new ValidationPipe({ whitelist: true, transform: true }),
  );
  // Раздача картинок номеров: /api/media/<имя файла> → ./files
  app.useStaticAssets('./files', { prefix: '/api/media' });
  await app.listen(process.env.HTTP_PORT ?? 3000);
}
bootstrap();
