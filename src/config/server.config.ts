// Конфигурация HTTP-сервера и раздачи медиа (рекомендация ревью: env только здесь)
export const serverConfig = {
  port: Number(process.env.HTTP_PORT) || 3000,
  host: process.env.HTTP_HOST || undefined,
  mediaDir: './files',
  mediaUrlPrefix: '/api/media/',
} as const;
