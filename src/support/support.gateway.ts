import {
  Inject,
  Injectable,
  OnModuleDestroy,
  OnModuleInit,
} from '@nestjs/common';
import { EventEmitter2 } from '@nestjs/event-emitter';
import {
  ConnectedSocket,
  MessageBody,
  SubscribeMessage,
  WebSocketGateway,
  WebSocketServer,
} from '@nestjs/websockets';
import { Server, Socket } from 'socket.io';
import type { RequestHandler } from 'express';
import { Message, SupportRequest } from './schemas/support-request.schema';
import {
  SUPPORT_NEW_MESSAGE_EVENT,
  SupportRequestsService,
} from './support-requests.service';
import { UsersService } from '../users/users.service';

/**
 * WebSocket-гейтвей чата техподдержки.
 * Сообщения отправляются через HTTP API; сервер по подписке из EventEmitter
 * рассылает их по комнатам: клиент эмитит `join-support-room` с id обращения
 * и получает `support-message` в формате сообщения из ТЗ 2.5.7.
 *
 * Вход в комнату разрешён только владельцу обращения и сотрудникам
 * (manager/admin): сессия подхватывается из handshake-куки той же
 * MemoryStore, что и у HTTP.
 */
@WebSocketGateway({ cors: { origin: '*' } })
@Injectable()
export class SupportGateway implements OnModuleInit, OnModuleDestroy {
  @WebSocketServer()
  server!: Server;

  private unsubscribe?: () => void;

  constructor(
    private readonly eventEmitter: EventEmitter2,
    private readonly requestsService: SupportRequestsService,
    private readonly usersService: UsersService,
    // Те же middleware, что и на HTTP-маршрутах (AppModule)
    @Inject('SESSION_MIDDLEWARE') private readonly sessionMiddleware: RequestHandler,
    @Inject('PASSPORT_INITIALIZE') private readonly passportInitialize: RequestHandler,
    @Inject('PASSPORT_SESSION') private readonly passportSession: RequestHandler,
  ) {}

  afterInit(server: Server) {
    // Прогоняем handshake-запрос через сессию и passport, чтобы в
    // обработчиках иметь socket.request.user (владелец/роль)
    server.use((socket, next) => {
      // socket.request — IncomingMessage; cast к типам express для middleware
      const req = socket.request as unknown as Parameters<RequestHandler>[0];
      const blankRes = {} as Parameters<RequestHandler>[1];
      this.sessionMiddleware(req, blankRes, () =>
        this.passportInitialize(req, blankRes, () =>
          this.passportSession(req, blankRes, () => next()),
        ),
      );
    });
  }

  onModuleInit() {
    const listener = (payload: { supportRequest: SupportRequest; message: Message }) => {
      const roomId = `support-${String(payload.supportRequest._id)}`;
      // Формат события — как формат сообщений API (ТЗ 2.5.7)
      this.mapMessage(payload.message)
        .then((item) => this.server?.to(roomId).emit('support-message', item))
        .catch(() => undefined);
    };
    this.eventEmitter.on(SUPPORT_NEW_MESSAGE_EVENT, listener);
    this.unsubscribe = () => this.eventEmitter.off(SUPPORT_NEW_MESSAGE_EVENT, listener);
  }

  onModuleDestroy() {
    this.unsubscribe?.();
  }

  // Вход в комнату обращения — только владелец или сотрудник
  @SubscribeMessage('join-support-room')
  async onJoinRoom(
    @ConnectedSocket() socket: Socket,
    @MessageBody() supportRequestId: string,
  ) {
    const user = (socket.request as { user?: { _id: unknown; role?: string } }).user;
    if (!user) {
      socket.emit('support-error', 'Требуется аутентификация');
      socket.disconnect(true);
      return;
    }
    try {
      const request = await this.requestsService.findById(String(supportRequestId));
      if (!request) throw new Error('not found');
      const isEmployee = user.role === 'manager' || user.role === 'admin';
      const isOwner = String(request.user) === String(user._id);
      if (!isEmployee && !isOwner) {
        socket.emit('support-error', 'Доступ к обращению запрещён');
        socket.disconnect(true);
        return;
      }
      socket.join(`support-${String(request._id)}`);
    } catch {
      socket.emit('support-error', 'Обращение не найдено');
      socket.disconnect(true);
    }
  }

  private async mapMessage(message: Message) {
    let authorName = 'Сотрудник поддержки';
    try {
      authorName = (await this.usersService.findById(String(message.author))).name;
    } catch {
      // имя по умолчанию
    }
    return {
      id: String((message as unknown as { _id: unknown })._id),
      createdAt: message.sentAt.toISOString(),
      text: message.text,
      readAt: message.readAt ? message.readAt.toISOString() : null,
      author: { id: String(message.author), name: authorName },
    };
  }
}
