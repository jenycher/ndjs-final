import { ValidationPipe } from '@nestjs/common';
import { NestFactory } from '@nestjs/core';
import { NestExpressApplication } from '@nestjs/platform-express';
import { AppModule } from './app.module';
import { ResponseExceptionFilter } from './common/response.filter';
import { serverConfig } from './config/server.config';

async function bootstrap() {
  const app = await NestFactory.create<NestExpressApplication>(AppModule);
  // Глобальная валидация DTO: поля сверх описанных в DTO отбрасываются, типы преобразуются
  app.useGlobalPipes(
    new ValidationPipe({ whitelist: true, transform: true }),
  );
  // Единый формат тела ошибок {status:'error', data} (коды ошибок не меняются)
  app.useGlobalFilters(new ResponseExceptionFilter());
  // Раздача картинок номеров: /api/media/<имя файла> → ./files
  app.useStaticAssets(serverConfig.mediaDir, { prefix: serverConfig.mediaUrlPrefix });
  if (serverConfig.host) {
    await app.listen(serverConfig.port, serverConfig.host);
  } else {
    await app.listen(serverConfig.port);
  }
}
bootstrap();
