import { Injectable, NotFoundException } from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import { Model, Types } from 'mongoose';
import {
  MarkMessagesAsReadDto,
  SupportRequest,
  SupportRequestDocument,
} from './schemas/support-request.schema';

// Сервис стороны сотрудника поддержки (ТЗ 1.4): непрочитанное — сообщения,
// отправленные пользователем (автором обращения)
@Injectable()
export class SupportRequestEmployeeService {
  constructor(
    @InjectModel(SupportRequest.name)
    private readonly requestModel: Model<SupportRequestDocument>,
  ) {}

  async markMessagesAsRead(params: MarkMessagesAsReadDto): Promise<void> {
    const request = await this.requestModel
      .findById(new Types.ObjectId(String(params.supportRequest)))
      .exec();
    if (!request) return;
    const ownerId = String(request.user);
    let changed = false;
    for (const message of request.messages) {
      const isFromUser = String(message.author) === ownerId;
      if (isFromUser && !message.readAt && message.sentAt < params.createdBefore) {
        message.readAt = new Date();
        changed = true;
      }
    }
    if (changed) await request.save();
  }

  // Непрочитанные сообщения от пользователя (автора обращения)
  async getUnreadCount(supportRequest: string): Promise<number> {
    const request = await this.requestModel
      .findById(new Types.ObjectId(String(supportRequest)))
      .exec();
    if (!request) return 0;
    const ownerId = String(request.user);
    return request.messages.filter(
      (m) => String(m.author) === ownerId && !m.readAt,
    ).length;
  }

  async closeRequest(supportRequest: string): Promise<void> {
    const request = await this.requestModel
      .findById(new Types.ObjectId(String(supportRequest)))
      .exec();
    if (!request) {
      throw new NotFoundException('Обращение не найдено');
    }
    request.isActive = false;
    await request.save();
  }
}
