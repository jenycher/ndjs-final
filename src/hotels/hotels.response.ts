import { Hotel } from './schemas/hotel.schema';
import { HotelRoom } from './schemas/hotel-room.schema';

export function toHotelResponse(hotel: Hotel) {
  return {
    id: String(hotel._id),
    title: hotel.title,
    description: hotel.description,
  };
}

export function toRoomResponse(
  room: HotelRoom,
  hotel?: Hotel,
  withEnabled = false,
) {
  const populated = room.hotel as unknown as Hotel | undefined;
  const hotelData =
    hotel && typeof hotel === 'object' && 'title' in hotel
      ? hotel
      : populated && typeof populated === 'object' && 'title' in populated
        ? populated
        : undefined;
  return {
    id: String(room._id),
    description: room.description,
    images: room.images ?? [],
    ...(withEnabled ? { isEnabled: room.isEnabled } : {}),
    hotel: hotelData
      ? {
          id: String(hotelData._id),
          title: hotelData.title,
          description: hotelData.description,
        }
      : room.hotel
        ? String(room.hotel)
        : undefined,
  };
}
