import { BadRequestException, Injectable, NotFoundException } from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import { isValidObjectId, Model, Types } from 'mongoose';
import {
  HotelRoom,
  HotelRoomDocument,
  SearchRoomsParams,
} from './schemas/hotel-room.schema';

@Injectable()
export class HotelRoomService {
  constructor(
    @InjectModel(HotelRoom.name)
    private readonly roomModel: Model<HotelRoomDocument>,
  ) {}

  async create(data: Partial<HotelRoom>): Promise<HotelRoom> {
    const room = new this.roomModel(data);
    return (await room.save()).toObject();
  }

  async findById(id: string): Promise<HotelRoom> {
    // Некорректный ID — ошибка клиента (400), а не CastError сервера (500)
    if (!isValidObjectId(id)) {
      throw new BadRequestException('Некорректный ID номера');
    }
    const room = await this.roomModel.findById(id).exec();
    if (!room) {
      throw new NotFoundException('Номер не найден');
    }
    return room.toObject();
  }

  // По ТЗ isEnabled — boolean или undefined (не передан → без фильтра)
  async search(params: SearchRoomsParams): Promise<HotelRoom[]> {
    const conditions: Record<string, unknown> = {};
    if (params.hotel !== undefined) {
      if (!isValidObjectId(params.hotel)) {
        throw new BadRequestException('Некорректный ID гостиницы');
      }
      conditions.hotel = new Types.ObjectId(String(params.hotel));
    }
    if (params.isEnabled !== undefined) {
      conditions.isEnabled = params.isEnabled;
    }
    const docs = await this.roomModel
      .find(conditions)
      .skip(params.offset ?? 0)
      .limit(params.limit ?? 0)
      .exec();
    return docs.map((d) => d.toObject());
  }

  async update(id: string, data: Partial<HotelRoom>): Promise<HotelRoom> {
    const room = await this.roomModel
      .findByIdAndUpdate(id, data, { new: true })
      .exec();
    if (!room) {
      throw new NotFoundException('Номер не найден');
    }
    return room.toObject();
  }
}
