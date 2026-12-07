import { Module } from '@nestjs/common';
import { EventEmitterModule } from '@nestjs/event-emitter';
import { MongooseModule } from '@nestjs/mongoose';
import {
  SupportRequest,
  SupportRequestSchema,
} from './schemas/support-request.schema';
import { SupportRequestsService } from './support-requests.service';
import { SupportRequestClientService } from './support-client.service';
import { SupportRequestEmployeeService } from './support-employee.service';
import { SupportGateway } from './support.gateway';
import { SupportController } from './support.controller';
import { UsersModule } from '../users/users.module';
import { AuthModule } from '../auth/auth.module';

@Module({
  imports: [
    MongooseModule.forFeature([
      { name: SupportRequest.name, schema: SupportRequestSchema },
    ]),
    UsersModule,
    // Провайдеры сессии/passport экспортирует AuthModule — нужны WS-гейтвею
    AuthModule,
    // Локальный EventEmitter-поток оповещений чата (требование ТЗ 1.4, п. 6)
    EventEmitterModule.forRoot(),
  ],
  controllers: [SupportController],
  providers: [
    SupportRequestsService,
    SupportRequestClientService,
    SupportRequestEmployeeService,
    SupportGateway,
  ],
  exports: [
    SupportRequestsService,
    SupportRequestClientService,
    SupportRequestEmployeeService,
  ],
})
export class SupportModule {}
