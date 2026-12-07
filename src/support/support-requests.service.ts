import { BadRequestException, Injectable, NotFoundException } from '@nestjs/common';
import { EventEmitter2 } from '@nestjs/event-emitter';
import { InjectModel } from '@nestjs/mongoose';
import { Model, Types } from 'mongoose';
import {
  GetChatListParams,
  Message,
  SendMessageDto,
  SupportRequest,
  SupportRequestDocument,
} from './schemas/support-request.schema';

export const SUPPORT_NEW_MESSAGE_EVENT = 'support.newMessage';

@Injectable()
export class SupportRequestsService {
  constructor(
    @InjectModel(SupportRequest.name)
    private readonly requestModel: Model<SupportRequestDocument>,
    private readonly eventEmitter: EventEmitter2,
  ) {}

  async findSupportRequests(params: GetChatListParams): Promise<SupportRequest[]> {
    const conditions: Record<string, unknown> = {};
    if (params.user !== undefined && params.user !== null) {
      conditions.user = new Types.ObjectId(String(params.user));
    }
    if (params.isActive !== undefined) {
      conditions.isActive = params.isActive;
    }
    const docs = await this.requestModel
      .find(conditions)
      .skip(params.offset ?? 0)
      .limit(params.limit ?? 0)
      .sort({ createdAt: -1 })
      .exec();
    return docs.map((d) => d.toObject());
  }

  async sendMessage(data: SendMessageDto): Promise<Message> {
    const request = await this.getRequest(data.supportRequest);
    if (!request.isActive) {
      throw new BadRequestException('Обращение закрыто');
    }
    // push создаёт внутренний subdocument с _id; возвращаем именно его,
    // иначе в ответе уйдёт id "undefined" (исходный POJO не мутируется)
    request.messages.push({
      author: new Types.ObjectId(String(data.author)),
      sentAt: new Date(),
      text: data.text,
      readAt: null,
    } as unknown as Message);
    await request.save();
    const saved = request.messages[request.messages.length - 1];
    const savedMessage = (saved as unknown as { toObject: () => unknown })
      .toObject() as unknown as Message;

    // Оповещение подписчиков через EventEmitter (требование ТЗ 1.4, п. 6)
    this.eventEmitter.emit(SUPPORT_NEW_MESSAGE_EVENT, {
      supportRequest: request.toObject(),
      message: savedMessage,
    });
    return savedMessage;
  }

  async findById(id: string): Promise<SupportRequest | null> {
    if (!/^[0-9a-fA-F]{24}$/.test(String(id))) {
      throw new BadRequestException('Некорректный ID обращения');
    }
    const request = await this.requestModel.findById(id).exec();
    return request?.toObject() ?? null;
  }

  async getMessages(supportRequest: string): Promise<Message[]> {
    const request = await this.getRequest(supportRequest);
    return request.messages.map(
      (m) => (m as unknown as { toObject: () => unknown }).toObject() as unknown as Message,
    );
  }

  // Подписка на новые сообщения обращения; возвращает функцию отписки (ТЗ 1.4)
  subscribe(
    handler: (supportRequest: SupportRequest, message: Message) => void,
  ): () => void {
    const listener = (payload: {
      supportRequest: SupportRequest;
      message: Message;
    }) => handler(payload.supportRequest, payload.message);
    this.eventEmitter.on(SUPPORT_NEW_MESSAGE_EVENT, listener);
    return () => this.eventEmitter.off(SUPPORT_NEW_MESSAGE_EVENT, listener);
  }

  private async getRequest(supportRequest: string | Types.ObjectId): Promise<SupportRequestDocument> {
    if (!/^[0-9a-fA-F]{24}$/.test(String(supportRequest))) {
      throw new BadRequestException('Некорректный ID обращения');
    }
    const request = await this.requestModel.findById(supportRequest).exec();
    if (!request) {
      throw new NotFoundException('Обращение не найдено');
    }
    return request;
  }
}
