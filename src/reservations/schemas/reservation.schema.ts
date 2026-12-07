import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';
import { HydratedDocument, Types } from 'mongoose';

@Schema()
export class Reservation {
  // Только для типизации: _id создаёт MongoDB автоматически
  _id?: string;

  @Prop({ type: Types.ObjectId, required: true })
  userId: Types.ObjectId;

  @Prop({ type: Types.ObjectId, required: true })
  hotelId: Types.ObjectId;

  @Prop({ type: Types.ObjectId, required: true })
  roomId: Types.ObjectId;

  @Prop({ type: Date, required: true })
  dateStart: Date;

  @Prop({ type: Date, required: true })
  dateEnd: Date;
}

export type ReservationDocument = HydratedDocument<Reservation>;
export const ReservationSchema = SchemaFactory.createForClass(Reservation);

export interface ReservationDto {
  userId: string | Types.ObjectId;
  hotelId: string | Types.ObjectId;
  roomId: string | Types.ObjectId;
  dateStart: Date;
  dateEnd: Date;
}

export interface ReservationSearchOptions {
  userId: string | Types.ObjectId;
  // Опционально: список броней без дат возвращает все брони пользователя
  dateStart?: Date;
  dateEnd?: Date;
}
