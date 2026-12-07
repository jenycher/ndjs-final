import { Module } from '@nestjs/common';
import { PassportModule } from '@nestjs/passport';
import session from 'express-session';
import passport from 'passport';
import { UsersModule } from '../users/users.module';
import { LocalStrategy } from './local.strategy';
import { SessionSerializer } from './session.serializer';
import { AuthController } from './auth.controller';
import { AuthenticatedGuard, LoginGuard, RolesGuard } from './guards';

@Module({
  imports: [
    UsersModule,
    PassportModule.register({ defaultStrategy: 'local' }),
  ],
  providers: [
    // Сессия в памяти приложения, как требует ТЗ
    {
      provide: 'SESSION_MIDDLEWARE',
      useFactory: () =>
        session({
          secret: process.env.SESSION_SECRET ?? 'ndjs-final-secret',
          resave: false,
          saveUninitialized: false,
        }),
    },
    { provide: 'PASSPORT_INITIALIZE', useValue: passport.initialize() },
    { provide: 'PASSPORT_SESSION', useValue: passport.session() },
    LocalStrategy,
    SessionSerializer,
    LoginGuard,
    AuthenticatedGuard,
    RolesGuard,
  ],
  controllers: [AuthController],
  exports: [
    'SESSION_MIDDLEWARE',
    'PASSPORT_INITIALIZE',
    'PASSPORT_SESSION',
    LoginGuard,
    AuthenticatedGuard,
    RolesGuard,
  ],
})
export class AuthModule {}
