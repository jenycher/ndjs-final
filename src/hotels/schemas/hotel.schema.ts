import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';
import { HydratedDocument } from 'mongoose';

@Schema({ timestamps: true })
export class Hotel {
  // Только для типизации: _id создаёт MongoDB автоматически
  _id?: string;

  @Prop({ required: true, unique: true })
  title: string;

  @Prop()
  description?: string;

  //@Prop для createdAt/updatedAt выставляет mongoose (timestamps: true)
  createdAt?: Date;
  updatedAt?: Date;
}

export type HotelDocument = HydratedDocument<Hotel>;
export const HotelSchema = SchemaFactory.createForClass(Hotel);

export interface SearchHotelParams {
  limit: number;
  offset: number;
  title: string;
}

export interface UpdateHotelParams {
  title: string;
  description: string;
}
