import {
  CanActivate,
  ExecutionContext,
  ForbiddenException,
  Injectable,
  SetMetadata,
  UnauthorizedException,
} from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { AuthGuard } from '@nestjs/passport';
import { Request } from 'express';
import { Role } from '../users/schemas/user.schema';

export const ROLES_KEY = 'roles';
export const Roles = (...roles: Role[]) => SetMetadata(ROLES_KEY, roles);

// Guard входа: прогоняет запрос через passport-local и кладёт пользователя в сессию.
// super.canActivate() только выставляет request.user, сессию создаёт logIn() — вызываем его явно.
// По ТЗ 2.3.1 вход доступен только не аутентифицированным
@Injectable()
export class LoginGuard extends AuthGuard('local') {
  async canActivate(context: ExecutionContext): Promise<boolean> {
    const request = context.switchToHttp().getRequest<Request>();
    if (request.isAuthenticated()) {
      throw new ForbiddenException('Вы уже вошли в систему');
    }
    const result = (await super.canActivate(context)) as boolean;
    await this.logIn(request);
    return result;
  }
}

// Проверка, что запрос из аутентифицированной сессии (req.user выставляет passport)
@Injectable()
export class AuthenticatedGuard implements CanActivate {
  canActivate(context: ExecutionContext): boolean {
    const request = context.switchToHttp().getRequest<Request>();
    if (!request.isAuthenticated()) {
      throw new UnauthorizedException('Требуется аутентификация');
    }
    return true;
  }
}

// Проверка ролей из метаданных @Roles(...)
@Injectable()
export class RolesGuard implements CanActivate {
  constructor(private readonly reflector: Reflector) {}

  canActivate(context: ExecutionContext): boolean {
    const request = context.switchToHttp().getRequest<Request>();
    if (!request.isAuthenticated()) {
      throw new UnauthorizedException('Требуется аутентификация');
    }
    const required = this.reflector.getAllAndOverride<Role[]>(
      ROLES_KEY,
      [context.getHandler(), context.getClass()],
    );
    const user = request.user as { role?: Role } | undefined;
    if (!user || !required.includes(user.role as Role)) {
      throw new ForbiddenException('Недостаточно прав');
    }
    return true;
  }
}
