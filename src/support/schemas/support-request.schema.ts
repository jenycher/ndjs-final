import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';
import { HydratedDocument, Schema as MongooseSchema, Types } from 'mongoose';

// Вложенное сообщение чата
@Schema({ _id: true })
export class Message {
  @Prop({ type: MongooseSchema.Types.ObjectId, required: true })
  author: Types.ObjectId;

  @Prop({ type: Date, required: true })
  sentAt: Date;

  @Prop({ required: true })
  text: string;

  // Пусто = сообщение ещё не прочитано получателем
  @Prop({ type: Date, default: null })
  readAt?: Date | null;
}

export const MessageSchema = SchemaFactory.createForClass(Message);

@Schema({ timestamps: false })
export class SupportRequest {
  // Только для типизации: _id создаёт MongoDB автоматически
  _id?: string;

  @Prop({ type: MongooseSchema.Types.ObjectId, ref: 'User', required: true })
  user: Types.ObjectId;

  @Prop({ type: Date, required: true })
  createdAt: Date;

  @Prop({ type: [MessageSchema], default: [] })
  messages: Message[];

  @Prop({ default: true })
  isActive: boolean;
}

export type SupportRequestDocument = HydratedDocument<SupportRequest>;
export const SupportRequestSchema = SchemaFactory.createForClass(SupportRequest);

export interface CreateSupportRequestDto {
  user: string | Types.ObjectId;
  text: string;
}

export interface SendMessageDto {
  author: string | Types.ObjectId;
  supportRequest: string | Types.ObjectId;
  text: string;
}

export interface MarkMessagesAsReadDto {
  user: string | Types.ObjectId;
  supportRequest: string | Types.ObjectId;
  createdBefore: Date;
}

export interface GetChatListParams {
  user?: string | Types.ObjectId | null;
  isActive?: boolean;
  limit?: number;
  offset?: number;
}
