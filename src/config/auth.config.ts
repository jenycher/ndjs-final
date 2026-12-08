// Конфигурация аутентификации (сессии)
export const authConfig = {
  // Секрет подписи cookie сессий; для продакшена задаётся в .env
  sessionSecret: process.env.SESSION_SECRET ?? 'ndjs-final-secret',
} as const;
