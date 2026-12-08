import { Controller, Get, Post, Request, UseGuards, HttpCode } from '@nestjs/common';
import { AuthenticatedGuard, LoginGuard } from './guards';
import { toUserResponse } from '../users/users.response';
import { ok } from '../common/response.handler';

@Controller('api/auth')
export class AuthController {
  @Post('login')
  @UseGuards(LoginGuard)
  // Локальная стратегия сама проверяет email/password и кладёт пользователя в сессию
  @HttpCode(200)
  async login(@Request() req: { user: unknown }) {
    return toUserResponse(req.user as never);
  }

  @Post('logout')
  @HttpCode(200)
  @UseGuards(AuthenticatedGuard)
  logout(@Request() req: { logout: (cb: () => void) => void; session: { destroy: (cb: () => void) => void } }) {
    return new Promise<void>((resolve) => {
      // Снимаем passport-пользователя и убиваем сессию: кукa connect.sid станет недействительной
      req.logout(() => {
        req.session.destroy(() => resolve());
      });
    });
  }

  @Get('session')
  @UseGuards(AuthenticatedGuard)
  session(@Request() req: { user: unknown }) {
    // Служебный эндпоинт не зафиксирован ТЗ → единый формат через ok()
    return ok(toUserResponse(req.user as never));
  }
}
