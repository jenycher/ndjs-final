import {
  BadRequestException,
  ForbiddenException,
  Injectable,
} from '@nestjs/common';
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
    // Известное ограничение: проверка и сохранение не атомарны — два одновременных
    // запроса на один диапазон теоретически могут пройти оба (нужны транзакции/
    // сериализация; для ТЗ диплома не требуется).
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
    const reservation = await this.reservationModel.findById(id).exec();
    if (!reservation) {
      throw new BadRequestException('Бронь не найдена');
    }
    // По ТЗ 2.2.3: чужая бронь → 403, отсутствующая → 400
    if (userId !== undefined && String(reservation.userId) !== userId) {
      throw new ForbiddenException('Это не ваша бронь');
    }
    await this.reservationModel.deleteOne({ _id: id }).exec();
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
