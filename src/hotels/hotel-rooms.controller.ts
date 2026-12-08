import {
  BadRequestException,
  Body,
  Controller,
  Get,
  Param,
  Post,
  Put,
  Query,
  UploadedFiles,
  UseGuards,
  UseInterceptors,
} from '@nestjs/common';
import { FileFieldsInterceptor } from '@nestjs/platform-express';
import { Types } from 'mongoose';
import { diskStorage } from 'multer';
import { extname } from 'path';
import { mkdirSync } from 'fs';
import { randomUUID } from 'crypto';
import { Express } from 'express';
import { Hotel } from './schemas/hotel.schema';
import { nonNegInt } from '../common/non-negative-int';
import { serverConfig } from '../config/server.config';
import { HotelRoomService } from './hotel-room.service';
import { HotelService } from './hotel.service';
import { toRoomResponse } from './hotels.response';
import { AuthenticatedGuard, Roles, RolesGuard } from '../auth/guards';

// Картинки номеров: пути берём из server.config (рекомендация ревью — env/пути в config)
const MEDIA_DIR = serverConfig.mediaDir;
const MEDIA_URL_PREFIX = serverConfig.mediaUrlPrefix;

const imageStorage = diskStorage({
  destination: (req, file, cb) => {
    mkdirSync(MEDIA_DIR, { recursive: true });
    cb(null, MEDIA_DIR);
  },
  filename: (req, file, cb) => {
    cb(null, `${randomUUID()}${extname(file.originalname).toLowerCase()}`);
  },
});

@Controller('api')
export class HotelRoomsController {
  constructor(
    private readonly roomService: HotelRoomService,
    private readonly hotelService: HotelService,
  ) {}

  // ==== Публичный API (2.1.1, 2.1.2) ====

  @Get('common/hotel-rooms')
  async searchRooms(
    @Query() query: { limit?: string; offset?: string; hotel?: string },
  ) {
    // Публично показываем только включённые номера
    const rooms = await this.roomService.search({
      limit: nonNegInt(query.limit, 10),
      offset: nonNegInt(query.offset, 0),
      ...(query.hotel ? { hotel: query.hotel } : {}),
      isEnabled: true,
    });
    if (rooms.length === 0) return [];
    // Объединяем populate в один запрос: гостиницы берём батчем
    const hotelIds = [...new Set(rooms.map((r) => String(r.hotel)))];
    const hotels = await this.hotelService.searchByIds(hotelIds);
    return rooms.map((r) =>
      toRoomResponse(r, hotels.get(String(r.hotel))),
    );
  }

  @Get('common/hotel-rooms/:id')
  async getRoom(@Param('id') id: string) {
    const room = await this.roomService.findById(id);
    let hotel: Hotel | undefined = undefined;
    try {
      hotel = await this.hotelService.findById(String(room.hotel));
    } catch {
      // Гостиница могла быть удалена — отдадим номер с id в поле hotel
    }
    return toRoomResponse(room, hotel, { detailHotel: true });
  }

  // ==== API администратора (2.1.6, 2.1.7) ====

  @Post('admin/hotel-rooms')
  @UseGuards(AuthenticatedGuard, RolesGuard)
  @Roles('admin')
  @UseInterceptors(
    FileFieldsInterceptor([{ name: 'images', maxCount: 20 }], {
      storage: imageStorage,
    }),
  )
  async createRoom(
    @Body() body: { description?: string; hotelId?: string },
    @UploadedFiles() files?: Record<string, Express.Multer.File[]>,
  ) {
    if (!body.hotelId) {
      throw new BadRequestException('Не указан hotelId');
    }
    const hotel = await this.hotelService.findById(body.hotelId);
    const room = await this.roomService.create({
      hotel: new Types.ObjectId(String(hotel._id)),
      description: body.description,
      images: this.toImageLinks(files),
    });
    return toRoomResponse(room, hotel, { withEnabled: true, detailHotel: true });
  }

  @Put('admin/hotel-rooms/:id')
  @UseGuards(AuthenticatedGuard, RolesGuard)
  @Roles('admin')
  @UseInterceptors(
    FileFieldsInterceptor([{ name: 'images', maxCount: 20 }], {
      storage: imageStorage,
    }),
  )
  async updateRoom(
    @Param('id') id: string,
    @Body() body: { description?: string; hotelId?: string; isEnabled?: string; images?: string[] },
    @UploadedFiles() files?: Record<string, Express.Multer.File[]>,
  ) {
    const room = await this.roomService.findById(id);
    // Если прислали новый hotelId — проверяем, что гостиница существует (404 иначе)
    const hotel = body.hotelId
      ? await this.hotelService.findById(body.hotelId)
      : undefined;

    if (body.isEnabled !== undefined && !['true', 'false'].includes(body.isEnabled)) {
      throw new BadRequestException('isEnabled должно быть true или false');
    }

    // Старые картинки (ссылки из body.images): в multipart одно значение приходит строкой,
    // несколько — массивом. Нормализуем в массив, чтобы не разложить строку по символам
    const oldImages =
      body.images === undefined
        ? []
        : Array.isArray(body.images)
          ? body.images
          : [body.images];
    const images = [...oldImages, ...this.toImageLinks(files)];

    const updated = await this.roomService.update(id, {
      description: body.description ?? room.description,
      // Обновляем картинки только когда прислали ссылки или файлы:
      // иначе частичный PUT (например, isEnabled) стёр бы существующие
      ...(oldImages.length || files?.images?.length ? { images } : {}),
      ...(body.isEnabled !== undefined ? { isEnabled: body.isEnabled === 'true' } : {}),
      ...(hotel ? { hotel: new Types.ObjectId(String(hotel._id)) } : {}),
    });
    if (hotel) {
      return toRoomResponse(updated, hotel, { withEnabled: true, detailHotel: true });
    }
    const currentHotel = await this.hotelService.findById(String(updated.hotel));
    return toRoomResponse(updated, currentHotel, { withEnabled: true, detailHotel: true });
  }

  private toImageLinks(files?: Record<string, Express.Multer.File[]>): string[] {
    return (files?.images ?? []).map((f) => `${MEDIA_URL_PREFIX}${f.filename}`);
  }
}
