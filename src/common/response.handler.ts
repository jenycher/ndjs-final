/**
 * Единый формат ответов API (рекомендация ревью диплома).
 *
 * ВАЖНО: форматы ответов эндпоинтов зафиксированы в ТЗ (разделы 2.1–2.5) —
 * их обёртывать в envelope нельзя. Хелпер применяется к эндпоинтам,
 * которых в ТЗ нет (служебные/доборные), и доступен как стандарт для новых.
 */
export interface ApiResponse<T> {
  status: 'ok' | 'error';
  data: T;
}

export function ok<T>(data: T): ApiResponse<T> {
  return { status: 'ok', data };
}

// Формат тела ошибки выравнивает ResponseExceptionFilter (src/common/response.filter.ts)
