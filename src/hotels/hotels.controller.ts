import { Body, Controller, Get, Param, Post, Put, Query, UseGuards } from '@nestjs/common';
import { HotelService } from './hotel.service';
import { toHotelResponse } from './hotels.response';
import { AuthenticatedGuard, Roles, RolesGuard } from '../auth/guards';
import { IsOptional, IsString, MinLength } from 'class-validator';
import { nonNegInt } from '../common/non-negative-int';

export class CreateHotelDto {
  @IsString()
  @MinLength(1)
  title: string;

  @IsOptional()
  @IsString()
  description?: string;
}

export class UpdateHotelDto {
  @IsOptional()
  @IsString()
  @MinLength(1)
  title?: string;

  @IsOptional()
  @IsString()
  description?: string;
}

@Controller('api/admin/hotels')
export class HotelsController {
  constructor(private readonly hotelService: HotelService) {}

  @Post()
  @UseGuards(AuthenticatedGuard, RolesGuard)
  @Roles('admin')
  async create(@Body() dto: CreateHotelDto) {
    return toHotelResponse(await this.hotelService.create(dto));
  }

  @Get()
  @UseGuards(AuthenticatedGuard, RolesGuard)
  @Roles('admin')
  async search(
    @Query() query: { limit?: string; offset?: string; title?: string },
  ) {
    const hotels = await this.hotelService.search({
      limit: nonNegInt(query.limit, 10),
      offset: nonNegInt(query.offset, 0),
      title: query.title ?? '',
    });
    return hotels.map(toHotelResponse);
  }

  @Put(':id')
  @UseGuards(AuthenticatedGuard, RolesGuard)
  @Roles('admin')
  async update(@Param('id') id: string, @Body() dto: UpdateHotelDto) {
    return toHotelResponse(await this.hotelService.update(id, dto));
  }
}
