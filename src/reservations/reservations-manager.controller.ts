import {
  Body,
  Controller,
  Delete,
  Get,
  HttpCode,
  Param,
  Post,
  UseGuards,
} from '@nestjs/common';
import { ReservationsService } from './reservations.service';
import { ReservationResponseService } from './reservation-response.service';
import { AuthenticatedGuard, Roles, RolesGuard } from '../auth/guards';
import { HotelRoomService } from '../hotels/hotel-room.service';
import { ReservationDto } from './schemas/reservation.schema';
import { isValidObjectId } from 'mongoose';

@Controller('api/manager/reservations')
@UseGuards(AuthenticatedGuard)
export class ManagerReservationsController {
  constructor(
    private readonly reservationsService: ReservationsService,
    private readonly responseService: ReservationResponseService,
  ) {}

  // Список броней конкретного пользователя (ТЗ 2.2.4)
  @Get(':userId')
  @Roles('manager')
  @UseGuards(RolesGuard)
  async listForUser(@Param('userId') userId: string) {
    if (!isValidObjectId(userId)) {
      return [];
    }
    const reservations = await this.reservationsService.getReservations({
      userId,
    });
    return this.responseService.toResponseList(reservations);
  }

  // Отмена бронирования менеджером (ТЗ 2.2.5)
  @Delete(':id')
  @HttpCode(200)
  @Roles('manager')
  @UseGuards(RolesGuard)
  async remove(@Param('id') id: string) {
    await this.reservationsService.removeReservation(id);
    return;
  }
}
