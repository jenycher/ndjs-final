import { Injectable } from '@nestjs/common';
import { ReservationsService } from './reservations.service';
import { toReservationResponse } from './reservations.response';
import { HotelService } from '../hotels/hotel.service';
import { HotelRoomService } from '../hotels/hotel-room.service';

// Обогащение брони данными номера и гостиницы для формата ответа ТЗ 2.2
@Injectable()
export class ReservationResponseService {
  constructor(
    private readonly reservationsService: ReservationsService,
    private readonly hotelService: HotelService,
    private readonly roomService: HotelRoomService,
  ) {}

  async toResponse(reservation: Awaited<ReturnType<ReservationsService['addReservation']>>) {
    let room, hotel;
    try {
      room = await this.roomService.findById(String(reservation.roomId));
      hotel = await this.hotelService.findById(String(reservation.hotelId));
    } catch {
      // Номер/гостиница могли быть удалены — брони отдаем с пустыми данными
    }
    return toReservationResponse(reservation, room, hotel);
  }

  async toResponseList(reservations: Awaited<ReturnType<ReservationsService['getReservations']>>) {
    return Promise.all(reservations.map((r) => this.toResponse(r)));
  }
}
