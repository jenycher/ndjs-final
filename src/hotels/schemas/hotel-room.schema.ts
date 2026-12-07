import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';
import { Types, HydratedDocument } from 'mongoose';
import { Hotel } from './hotel.schema';

@Schema({ timestamps: true })
export class HotelRoom {
  // Только для типизации: _id создаёт MongoDB автоматически
  _id?: string;

  @Prop({ type: Types.ObjectId, ref: Hotel.name, required: true })
  hotel: Types.ObjectId;

  @Prop()
  description?: string;

  @Prop({ type: [String], default: [] })
  images: string[];

  @Prop({ default: true })
  isEnabled: boolean;

  createdAt?: Date;
  updatedAt?: Date;
}

export type HotelRoomDocument = HydratedDocument<HotelRoom>;
export const HotelRoomSchema = SchemaFactory.createForClass(HotelRoom);

export interface SearchRoomsParams {
  limit: number;
  offset: number;
  // Опционально: фильтр по гостинице может не передаваться
  hotel?: Types.ObjectId | string;
  isEnabled?: boolean;
}
