import {
  BadRequestException,
  Body,
  Controller,
  ForbiddenException,
  Get,
  Post,
  Query,
  Req,
  UseGuards,
} from '@nestjs/common';
import type { Request } from 'express';
import { UsersService } from './users.service';
import { ROLES, Role, SearchUserParams } from './schemas/user.schema';
import { toUserResponse } from './users.response';
import { nonNegInt } from '../common/non-negative-int';
import { RolesGuard } from '../auth/guards';
import { Roles } from '../auth/guards';
import { RegisterDto } from './dto/register.dto';
import * as bcrypt from 'bcryptjs';

@Controller('api')
export class UsersController {
  constructor(private readonly usersService: UsersService) {}

  // Регистрация клиента (ТЗ 2.3.3), доступна только не аутентифицированным
  // Поле role игнорируется: регистрация всегда создаёт роль client
  @Post('client/register')
  async register(@Req() req: Request, @Body() dto: RegisterDto) {
    if (req.isAuthenticated()) {
      throw new ForbiddenException('Чтобы зарегистрироваться, выйдите из системы');
    }
    const existing = await this.usersService.findByEmail(dto.email);
    if (existing) {
      throw new BadRequestException('Email уже занят');
    }
    const user = await this.usersService.create({
      email: dto.email,
      passwordHash: await bcrypt.hash(dto.password, 10),
      name: dto.name,
      contactPhone: dto.contactPhone,
      role: ROLES[0],
    });
    return toUserResponse(user);
  }

  // Создание пользователя администратором (ТЗ 2.4.1)
  @Post('admin/users')
  @Roles('admin')
  @UseGuards(RolesGuard)
  async createUser(@Body() dto: RegisterDto) {
    if (!ROLES.includes(dto.role as Role)) {
      throw new BadRequestException('Недопустимая роль');
    }
    const existing = await this.usersService.findByEmail(dto.email);
    if (existing) {
      throw new BadRequestException('Email уже занят');
    }
    const user = await this.usersService.create({
      email: dto.email,
      passwordHash: await bcrypt.hash(dto.password, 10),
      name: dto.name,
      contactPhone: dto.contactPhone,
      role: dto.role as Role,
    });
    return toUserResponse(user, true);
  }

  // Список пользователей (ТЗ 2.4.2): admin и manager с частичным поиском
  @Get('admin/users')
  @Roles('admin')
  @UseGuards(RolesGuard)
  adminList(@Query() query: { limit?: string; offset?: string; email?: string; name?: string; contactPhone?: string }) {
    return this.list(query);
  }

  @Get('manager/users')
  @Roles('manager')
  @UseGuards(RolesGuard)
  managerList(@Query() query: { limit?: string; offset?: string; email?: string; name?: string; contactPhone?: string }) {
    return this.list(query);
  }

  private list(query: { limit?: string; offset?: string; email?: string; name?: string; contactPhone?: string }) {
    return this.usersService
      .findAll({
        limit: nonNegInt(query.limit, 10),
        offset: nonNegInt(query.offset, 0),
        email: query.email ?? '',
        name: query.name ?? '',
        contactPhone: query.contactPhone ?? '',
      })
      .then((users) => users.map((u) => toUserResponse(u)));
  }
}
