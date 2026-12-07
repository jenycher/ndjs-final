import { Module } from '@nestjs/common';
import { MongooseModule } from '@nestjs/mongoose';
import { Reservation, ReservationSchema } from './schemas/reservation.schema';
import { ReservationsService } from './reservations.service';

// Модуль броней самостоятелен: хранит только id пользователя/гостиницы/номера,
// не обращается к модулям «Пользователи» и «Гостиницы» (требование ТЗ 1.3)
@Module({
  imports: [
    MongooseModule.forFeature([
      { name: Reservation.name, schema: ReservationSchema },
    ]),
  ],
  providers: [ReservationsService],
  exports: [ReservationsService],
})
export class ReservationsModule {}
