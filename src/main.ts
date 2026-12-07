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
  const host = process.env.HTTP_HOST;
  if (host) {
    await app.listen(Number(process.env.HTTP_PORT ?? 3000), host);
  } else {
    await app.listen(Number(process.env.HTTP_PORT ?? 3000));
  }
}
bootstrap();
