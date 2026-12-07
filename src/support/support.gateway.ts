import { Injectable, OnModuleDestroy, OnModuleInit } from '@nestjs/common';
import { EventEmitter2 } from '@nestjs/event-emitter';
import { ConnectedSocket, MessageBody, SubscribeMessage, WebSocketGateway, WebSocketServer } from '@nestjs/websockets';
import { Socket, Server } from 'socket.io';
import { Message, SupportRequest } from './schemas/support-request.schema';
import { SUPPORT_NEW_MESSAGE_EVENT } from './support-requests.service';

/**
 * WebSocket-гейтвей чата техподдержки.
 * Сообщения отправляются через HTTP API; сервер по подписке из EventEmitter
 * рассылает их по комнатам: клиент эмитит `join-support-room` с id обращения
 * и получает `support-message` на каждое новое сообщение.
 */
@WebSocketGateway({ cors: { origin: '*' } })
@Injectable()
export class SupportGateway implements OnModuleInit, OnModuleDestroy {
  @WebSocketServer()
  server!: Server;

  private unsubscribe?: () => void;

  constructor(private readonly eventEmitter: EventEmitter2) {}

  onModuleInit() {
    const listener = (payload: { supportRequest: SupportRequest; message: Message }) => {
      const roomId = `support-${String(payload.supportRequest._id)}`;
      this.server?.to(roomId).emit('support-message', payload.message);
    };
    this.eventEmitter.on(SUPPORT_NEW_MESSAGE_EVENT, listener);
    this.unsubscribe = () => this.eventEmitter.off(SUPPORT_NEW_MESSAGE_EVENT, listener);
  }

  onModuleDestroy() {
    this.unsubscribe?.();
  }

  // Вход в комнату обращения
  @SubscribeMessage('join-support-room')
  onJoinRoom(
    @MessageBody() supportRequestId: string,
    @ConnectedSocket() socket: Socket,
  ) {
    socket.join(`support-${String(supportRequestId)}`);
  }
}
