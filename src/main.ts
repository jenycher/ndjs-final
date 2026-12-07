import { ValidationPipe } from '@nestjs/common';
import { NestFactory } from '@nestjs/core';
import { AppModule } from './app.module';

async function bootstrap() {
  const app = await NestFactory.create(AppModule);
  // Глобальная валидация DTO: поля сверх описанных в DTO отбрасываются, типы преобразуются
  app.useGlobalPipes(
    new ValidationPipe({ whitelist: true, transform: true }),
  );
  await app.listen(process.env.HTTP_PORT ?? 3000);
}
bootstrap();
