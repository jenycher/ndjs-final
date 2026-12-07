import { BadRequestException, Injectable } from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import { Model, Types } from 'mongoose';
import {
  Reservation,
  ReservationDocument,
  ReservationDto,
  ReservationSearchOptions,
} from './schemas/reservation.schema';

@Injectable()
export class ReservationsService {
  constructor(
    @InjectModel(Reservation.name)
    private readonly reservationModel: Model<ReservationDocument>,
  ) {}

  // Создание брони с проверкой занятости номера на выбранный диапазон дат
  async addReservation(data: ReservationDto): Promise<Reservation> {
    if (data.dateEnd <= data.dateStart) {
      throw new BadRequestException(
        'Дата выезда должна быть позже даты заезда',
      );
    }
    // Номер занят, если существует бронь с пересекающимся интервалом:
    // start < newEnd и end > newStart (интервалы полуоткрытые).
    // Кастуем id явно: строка-uid не приводится к ObjectId при поиске автоматически
    const overlap = await this.reservationModel.findOne({
      roomId: new Types.ObjectId(String(data.roomId)),
      dateStart: { $lt: data.dateEnd },
      dateEnd: { $gt: data.dateStart },
    });
    if (overlap) {
      throw new BadRequestException('Номер занят на выбранные даты');
    }
    const reservation = new this.reservationModel({
      userId: new Types.ObjectId(String(data.userId)),
      hotelId: new Types.ObjectId(String(data.hotelId)),
      roomId: new Types.ObjectId(String(data.roomId)),
      dateStart: data.dateStart,
      dateEnd: data.dateEnd,
    });
    return (await reservation.save()).toObject();
  }

  // userId ограничивает удаление собственными бронями клиента;
  // менеджер отменяет любую бронь без userId
  async removeReservation(id: string, userId?: string): Promise<void> {
    if (!/^[0-9a-fA-F]{24}$/.test(id)) {
      throw new BadRequestException('Некорректный ID брони');
    }
    const conditions: Record<string, unknown> = { _id: id };
    if (userId !== undefined) {
      conditions.userId = new Types.ObjectId(userId);
    }
    const deleted = await this.reservationModel
      .deleteOne(conditions)
      .exec();
    if (deleted.deletedCount === 0) {
      throw new BadRequestException('Бронь не найдена');
    }
  }

  async getReservations(
    filter: ReservationSearchOptions,
  ): Promise<Array<Reservation>> {
    const conditions: Record<string, unknown> = {
      userId: new Types.ObjectId(String(filter.userId)),
    };
    if (filter.dateStart !== undefined) {
      conditions.dateStart = { $gte: filter.dateStart };
    }
    if (filter.dateEnd !== undefined) {
      conditions.dateEnd = { $lte: filter.dateEnd };
    }
    const docs = await this.reservationModel.find(conditions).exec();
    return docs.map((d) => d.toObject());
  }
}
