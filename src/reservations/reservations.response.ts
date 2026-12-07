import { Reservation } from './schemas/reservation.schema';
import { Hotel } from '../hotels/schemas/hotel.schema';
import { HotelRoom } from '../hotels/schemas/hotel-room.schema';

// Формат ответа ТЗ 2.2: даты + вложенные данные номера и гостиницы.
// Поле id сверх формата: без него отмена брони (DELETE /:id) невозможна
export function toReservationResponse(
  reservation: Reservation,
  room?: HotelRoom,
  hotel?: Hotel,
) {
  return {
    id: String(reservation._id),
    startDate: reservation.dateStart.toISOString(),
    endDate: reservation.dateEnd.toISOString(),
    hotelRoom: room
      ? { description: room.description ?? '', images: room.images ?? [] }
      : undefined,
    hotel: hotel
      ? { title: hotel.title, description: hotel.description ?? '' }
      : undefined,
  };
}
