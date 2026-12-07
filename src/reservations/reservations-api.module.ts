import { Module } from '@nestjs/common';
import { ReservationsModule } from './reservations.module';
import { HotelsModule } from '../hotels/hotels.module';
import { ClientReservationsController } from './reservations-client.controller';
import { ManagerReservationsController } from './reservations-manager.controller';
import { ReservationResponseService } from './reservation-response.service';

// WEB API броней: объединяет чистый ReservationsModule с данными гостиниц
// для формата ответов ТЗ 2.2 (hotelRoom + hotel в каждом ответе)
@Module({
  imports: [ReservationsModule, HotelsModule],
  controllers: [ClientReservationsController, ManagerReservationsController],
  providers: [ReservationResponseService],
})
export class ReservationsApiModule {}
