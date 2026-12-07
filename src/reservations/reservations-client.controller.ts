import {
  BadRequestException,
  Body,
  Controller,
  Delete,
  Get,
  HttpCode,
  Param,
  Post,
  Req,
  UseGuards,
} from '@nestjs/common';
import type { Request } from 'express';
import { ReservationsService } from './reservations.service';
import { ReservationResponseService } from './reservation-response.service';
import { AuthenticatedGuard, Roles, RolesGuard } from '../auth/guards';
import { HotelRoomService } from '../hotels/hotel-room.service';

function parseDate(value: unknown, name: string): Date {
  const date = new Date(String(value));
  if (isNaN(date.getTime())) {
    throw new BadRequestException(`Некорректная дата: ${name}`);
  }
  return date;
}

@Controller('api/client/reservations')
@UseGuards(AuthenticatedGuard)
export class ClientReservationsController {
  constructor(
    private readonly reservationsService: ReservationsService,
    private readonly roomService: HotelRoomService,
    private readonly responseService: ReservationResponseService,
  ) {}

  // Бронирование номера клиентом (ТЗ 2.2.1)
  @Post()
  @Roles('client')
  @UseGuards(RolesGuard)
  async create(
    @Req() req: Request,
    @Body() body: { hotelRoom?: string; startDate?: string; endDate?: string },
  ) {
    if (!body.hotelRoom) {
      throw new BadRequestException('Не указан номер (hotelRoom)');
    }
    // По ТЗ 2.2.1 несуществующий/отключённый номер → 400
    let room: Awaited<ReturnType<HotelRoomService['findById']>>;
    try {
      room = await this.roomService.findById(body.hotelRoom);
    } catch {
      throw new BadRequestException('Номер не найден');
    }
    if (!room.isEnabled) {
      throw new BadRequestException('Номер отключён');
    }
    const dateStart = parseDate(body.startDate, 'startDate');
    // Бронь в прошлом не имеет бизнес-смысла
    const today = new Date();
    today.setHours(0, 0, 0, 0);
    if (dateStart < today) {
      throw new BadRequestException('Дата заезда не может быть в прошлом');
    }
    const reservation = await this.reservationsService.addReservation({
      userId: (req.user as { _id: string })._id,
      hotelId: String(room.hotel),
      roomId: body.hotelRoom,
      dateStart,
      dateEnd: parseDate(body.endDate, 'endDate'),
    });
    return this.responseService.toResponse(reservation);
  }

  // Список броней текущего пользователя (ТЗ 2.2.2)
  @Get()
  @Roles('client')
  @UseGuards(RolesGuard)
  async list(@Req() req: Request) {
    const reservations = await this.reservationsService.getReservations({
      userId: (req.user as { _id: string })._id,
    });
    return this.responseService.toResponseList(reservations);
  }

  // Отмена бронирования клиентом (ТЗ 2.2.3)
  @Delete(':id')
  @HttpCode(200)
  @Roles('client')
  @UseGuards(RolesGuard)
  async remove(@Req() req: Request, @Param('id') id: string) {
    // Клиент отменяет только свои брони
    await this.reservationsService.removeReservation(id, String((req.user as { _id: string })._id));
    return;
  }
}
