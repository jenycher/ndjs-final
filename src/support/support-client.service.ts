import { Injectable } from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import { Model, Types } from 'mongoose';
import {
  SupportRequest,
  SupportRequestDocument,
  CreateSupportRequestDto,
  MarkMessagesAsReadDto,
} from './schemas/support-request.schema';

// Сервис стороны клиента (ТЗ 1.4): непрочитанное — сообщения, отправленные
// сотрудниками поддержки, т.е. не автором обращения
@Injectable()
export class SupportRequestClientService {
  constructor(
    @InjectModel(SupportRequest.name)
    private readonly requestModel: Model<SupportRequestDocument>,
  ) {}

  async createSupportRequest(data: CreateSupportRequestDto): Promise<SupportRequest> {
    const request = new this.requestModel({
      user: new Types.ObjectId(String(data.user)),
      createdAt: new Date(),
      isActive: true,
      messages: [
        {
          author: new Types.ObjectId(String(data.user)),
          sentAt: new Date(),
          text: data.text,
          readAt: null,
        },
      ],
    });
    return (await request.save()).toObject();
  }

  async markMessagesAsRead(params: MarkMessagesAsReadDto): Promise<void> {
    const request = await this.requestModel
      .findById(new Types.ObjectId(String(params.supportRequest)))
      .exec();
    if (!request) return;
    const ownerId = String(request.user);
    let changed = false;
    for (const message of request.messages) {
      const isEmployees = String(message.author) !== ownerId;
      if (isEmployees && !message.readAt && message.sentAt < params.createdBefore) {
        message.readAt = new Date();
        changed = true;
      }
    }
    if (changed) await request.save();
  }

  // Непрочитанные сообщения от сотрудников поддержки
  async getUnreadCount(supportRequest: string): Promise<number> {
    const request = await this.requestModel
      .findById(new Types.ObjectId(String(supportRequest)))
      .exec();
    if (!request) return 0;
    const ownerId = String(request.user);
    return request.messages.filter(
      (m) => String(m.author) !== ownerId && !m.readAt,
    ).length;
  }
}
