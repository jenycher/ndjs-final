import {
  BadRequestException,
  Body,
  Controller,
  ForbiddenException,
  Get,
  HttpCode,
  Param,
  Post,
  Query,
  Req,
  UseGuards,
} from '@nestjs/common';
import type { Request } from 'express';
import { nonNegInt } from '../common/non-negative-int';
import { ok } from '../common/response.handler';
import { SupportRequestsService } from './support-requests.service';
import { SupportRequestClientService } from './support-client.service';
import { SupportRequestEmployeeService } from './support-employee.service';
import { UsersService } from '../users/users.service';
import {
  AuthenticatedGuard,
  Roles,
  RolesGuard,
} from '../auth/guards';
import { Role } from '../users/schemas/user.schema';

interface SessionUser {
  _id: string;
  role: Role;
  name: string;
}

function toChatListItem(
  request: { _id?: unknown; createdAt?: Date; isActive: boolean },
  hasNewMessages: boolean,
  client?: { _id?: unknown; name?: string; email?: string; contactPhone?: string },
) {
  return {
    id: String(request._id),
    createdAt: (request.createdAt ?? new Date()).toISOString(),
    isActive: request.isActive,
    hasNewMessages,
    ...(client
      ? {
          client: {
            id: String(client._id),
            name: client.name,
            email: client.email,
            contactPhone: client.contactPhone,
          },
        }
      : {}),
  };
}

function toMessageItem(
  message: { _id?: unknown; sentAt?: Date; text?: string; readAt?: Date | null; author?: unknown },
  authorName: string,
) {
  return {
    id: String(message._id),
    createdAt: (message.sentAt ?? new Date()).toISOString(),
    text: message.text,
    readAt: message.readAt ? message.readAt.toISOString() : null,
    author: { id: String(message.author), name: authorName },
  };
}

// Доступ к чату: владелец обращения или сотрудник (manager/admin)
function assertChatAccess(sessionUser: SessionUser, requestUserId: unknown) {
  const isEmployee = sessionUser.role === 'manager' || sessionUser.role === 'admin';
  const isOwner = String(sessionUser._id) === String(requestUserId);
  if (!isEmployee && !isOwner) {
    throw new ForbiddenException('Доступ к обращению запрещён');
  }
}

@Controller('api')
@UseGuards(AuthenticatedGuard)
export class SupportController {
  constructor(
    private readonly requestsService: SupportRequestsService,
    private readonly clientService: SupportRequestClientService,
    private readonly employeeService: SupportRequestEmployeeService,
    private readonly usersService: UsersService,
  ) {}

  private sessionUser(req: Request): SessionUser {
    return req.user as SessionUser;
  }

  // isActive читаем строго: 'true'/'false' — фильтр, мусор или не передан — фильтра нет
  private isActiveFilter(value?: string) {
    return value !== undefined && ['true', 'false'].includes(value)
      ? { isActive: value === 'true' }
      : {};
  }

  // ==== Клиент (2.5.1, 2.5.2) ====

  @Post('client/support-requests')
  @Roles('client')
  @UseGuards(RolesGuard)
  async create(@Req() req: Request, @Body() body: { text?: string }) {
    if (!body.text) {
      throw new BadRequestException('Не передан текст обращения');
    }
    const request = await this.clientService.createSupportRequest({
      user: this.sessionUser(req)._id,
      text: body.text,
    });
    const unread = await this.clientService.getUnreadCount(String(request._id));
    return toChatListItem(request, unread > 0);
  }

  @Get('client/support-requests')
  @Roles('client')
  @UseGuards(RolesGuard)
  async clientList(
    @Req() req: Request,
    @Query() query: { limit?: string; offset?: string; isActive?: string },
  ) {
    const requests = await this.requestsService.findSupportRequests({
      user: this.sessionUser(req)._id,
      ...this.isActiveFilter(query.isActive),
      limit: nonNegInt(query.limit, 0),
      offset: nonNegInt(query.offset, 0),
    });
    const items = await Promise.all(
      requests.map(async (r) => ({
        item: toChatListItem(r, (await this.clientService.getUnreadCount(String(r._id))) > 0),
      })),
    );
    return items.map((x) => x.item);
  }

  // ==== Менеджер (2.5.3) ====

  @Get('manager/support-requests')
  @Roles('manager')
  @UseGuards(RolesGuard)
  async managerList(
    @Query() query: { limit?: string; offset?: string; isActive?: string },
  ) {
    const requests = await this.requestsService.findSupportRequests({
      ...this.isActiveFilter(query.isActive),
      limit: nonNegInt(query.limit, 0),
      offset: nonNegInt(query.offset, 0),
    });
    const items = await Promise.all(
      requests.map(async (r) => ({
        item: toChatListItem(
          r,
          (await this.employeeService.getUnreadCount(String(r._id))) > 0,
          await this.safeClient(String(r.user)),
        ),
      })),
    );
    return items.map((x) => x.item);
  }

  // Владелец обращения мог быть удалён — подставляем заглушку вместо уроненного списка
  private async safeClient(userId: string) {
    try {
      return await this.usersService.findById(userId);
    } catch {
      return { _id: userId, name: '(пользователь удалён)', email: '', contactPhone: '' };
    }
  }

  // ==== Общий доступ (2.5.4–2.5.6) ====

  @Get('common/support-requests/:id/messages')
  async messages(@Req() req: Request, @Param('id') id: string) {
    const request = await this.loadRequest(id);
    assertChatAccess(this.sessionUser(req), request.user);
    const messages = await this.requestsService.getMessages(String(request._id));
    return Promise.all(
      messages.map(async (m) => {
        const author = await this.safeAuthor(String(m.author));
        return toMessageItem(m, author);
      }),
    );
  }

  @Post('common/support-requests/:id/messages')
  async sendMessage(
    @Req() req: Request,
    @Param('id') id: string,
    @Body() body: { text?: string },
  ) {
    if (!body.text) {
      throw new BadRequestException('Не передан текст сообщения');
    }
    const request = await this.loadRequest(id);
    assertChatAccess(this.sessionUser(req), request.user);
    const message = await this.requestsService.sendMessage({
      author: this.sessionUser(req)._id,
      supportRequest: String(request._id),
      text: body.text,
    });
    return toMessageItem(message, this.sessionUser(req).name);
  }

  @Post('common/support-requests/:id/messages/read')
  @HttpCode(200)
  async markRead(
    @Req() req: Request,
    @Param('id') id: string,
    @Body() body: { createdBefore?: string },
  ) {
    const request = await this.loadRequest(id);
    assertChatAccess(this.sessionUser(req), request.user);
    const isEmployee =
      this.sessionUser(req).role === 'manager' || this.sessionUser(req).role === 'admin';
    const params = {
      user: this.sessionUser(req)._id,
      supportRequest: String(request._id),
      // Мусорная дата → 400: иначе Invalid Date «отмечает» ноль сообщений, будто успех
      createdBefore: body.createdBefore ? this.parseDate(body.createdBefore) : new Date(),
    };
    if (isEmployee) {
      await this.employeeService.markMessagesAsRead(params);
    } else {
      await this.clientService.markMessagesAsRead(params);
    }
    return { success: true };
  }

  // Закрытие обращения сотрудником: в ТЗ есть closeRequest, но нет API-маршрута —
  // добавляем для полноты чата консультанта. Маршрут не зафиксирован ТЗ → единый
  // формат ответа через ok() (ТЗ-эндпоинты возвращают форматы ТЗ без обёртки)
  @Post('manager/support-requests/:id/close')
  @HttpCode(200)
  @Roles('manager')
  @UseGuards(RolesGuard)
  async close(@Param('id') id: string) {
    await this.employeeService.closeRequest(id);
    return ok({ success: true });
  }

  private parseDate(value: string): Date {
    const date = new Date(value);
    if (isNaN(date.getTime())) {
      throw new BadRequestException('Некорректная дата createdBefore');
    }
    return date;
  }

  private async loadRequest(id: string) {
    const request = await this.requestsService.findById(id);
    if (!request) {
      throw new BadRequestException('Обращение не найдено');
    }
    return request;
  }

  private async safeAuthor(authorId: string): Promise<string> {
    try {
      const user = await this.usersService.findById(authorId);
      return user.name;
    } catch {
      return 'Сотрудник поддержки';
    }
  }
}
