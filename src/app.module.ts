import { Inject, Module, MiddlewareConsumer, NestModule } from '@nestjs/common';
import type { RequestHandler } from 'express';
import { ConfigModule, ConfigService } from '@nestjs/config';
import { MongooseModule } from '@nestjs/mongoose';
import { AppController } from './app.controller';
import { AppService } from './app.service';
import { UsersModule } from './users/users.module';
import { AuthModule } from './auth/auth.module';
import { HotelsModule } from './hotels/hotels.module';
import { ReservationsApiModule } from './reservations/reservations-api.module';

@Module({
  imports: [
    ConfigModule.forRoot({ isGlobal: true }),
    MongooseModule.forRootAsync({
      useFactory: (config: ConfigService) => ({
        uri: config.get('MONGO_URL') ?? 'mongodb://127.0.0.1:27017/ndjs-final',
      }),
      inject: [ConfigService],
    }),
    // TODO: SupportModule
    UsersModule,
    AuthModule,
    HotelsModule,
    ReservationsApiModule,
  ],
  controllers: [AppController],
  providers: [AppService],
})
export class AppModule implements NestModule {
  // Сессия и passport выставляются в AuthModule как провайдеры и подключаются на все маршруты
  constructor(
    @Inject('SESSION_MIDDLEWARE') private readonly sessionMiddleware: RequestHandler,
    @Inject('PASSPORT_INITIALIZE') private readonly passportInitialize: RequestHandler,
    @Inject('PASSPORT_SESSION') private readonly passportSession: RequestHandler,
  ) {}

  // Порядок важен: сессия → passport.initialize → passport.session
  configure(consumer: MiddlewareConsumer) {
    consumer
      .apply(this.sessionMiddleware, this.passportInitialize, this.passportSession)
      .forRoutes('*');
  }
}
