import { BadRequestException, Injectable, NotFoundException } from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import { isValidObjectId, Model } from 'mongoose';
import {
  Hotel,
  HotelDocument,
  SearchHotelParams,
} from './schemas/hotel.schema';

function escapeRegExp(value: string): string {
  return value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

@Injectable()
export class HotelService {
  constructor(
    @InjectModel(Hotel.name) private readonly hotelModel: Model<HotelDocument>,
  ) {}

  async create(data: { title: string; description?: string }): Promise<Hotel> {
    const hotel = new this.hotelModel(data);
    return (await hotel.save()).toObject();
  }

  async findById(id: string): Promise<Hotel> {
    // Некорректный ID — ошибка клиента (400), а не CastError сервера (500)
    if (!isValidObjectId(id)) {
      throw new BadRequestException('Некорректный ID гостиницы');
    }
    const hotel = await this.hotelModel.findById(id).exec();
    if (!hotel) {
      throw new NotFoundException('Гостиница не найдена');
    }
    return hotel.toObject();
  }

  // Поиск по частичному совпадению заголовка (как по ТЗ 1.1 «Пользователи») с пагинацией
  async search(params: SearchHotelParams): Promise<Hotel[]> {
    const conditions = params.title
      ? { title: new RegExp(escapeRegExp(params.title), 'i') }
      : {};
    const docs = await this.hotelModel
      .find(conditions)
      .skip(params.offset ?? 0)
      .limit(params.limit ?? 0)
      .exec();
    return docs.map((d) => d.toObject());
  }

  // Обновление может быть частичным (только title или только description)
  async update(id: string, data: { title?: string; description?: string }): Promise<Hotel> {
    const hotel = await this.hotelModel
      .findByIdAndUpdate(id, data, { new: true })
      .exec();
    if (!hotel) {
      throw new NotFoundException('Гостиница не найдена');
    }
    return hotel.toObject();
  }

  // Пакетная выборка для populate номеров в публичном поиске
  async searchByIds(ids: string[]): Promise<Map<string, Hotel>> {
    if (ids.length === 0) return new Map();
    const docs = await this.hotelModel
      .find({ _id: { $in: ids } })
      .exec();
    return new Map(docs.map((d) => [String(d._id), d.toObject()]));
  }
}
