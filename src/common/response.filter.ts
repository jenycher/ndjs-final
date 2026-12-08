import {
  ArgumentsHost,
  Catch,
  ExceptionFilter,
  HttpException,
  HttpStatus,
} from '@nestjs/common';
import type { Response } from 'express';

/**
 * Единое тело ответов об ошибках: { status: 'error', data: {...} }
 * HTTP-коды при этом не меняются (4xx/5xx по ТЗ сохраняются).
 */
@Catch()
export class ResponseExceptionFilter implements ExceptionFilter {
  catch(exception: unknown, host: ArgumentsHost) {
    const response = host.switchToHttp().getResponse<Response>();

    if (exception instanceof HttpException) {
      response
        .status(exception.getStatus())
        .json({
          status: 'error',
          data: exception.getResponse(),
        });
      return;
    }

    // Неожиданная ошибка — не раскрываем внутренности
    response.status(HttpStatus.INTERNAL_SERVER_ERROR).json({
      status: 'error',
      data: { message: 'Internal server error' },
    });
  }
}
