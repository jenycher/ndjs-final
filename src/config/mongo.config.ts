// Конфигурация подключения к MongoDB
export const mongoConfig = {
  // Fallback нужен для запуска без .env (например, под docker compose,
  // где MONGO_URL задаётся в docker-compose.yaml)
  uri: process.env.MONGO_URL ?? 'mongodb://127.0.0.1:27017/ndjs-final',
} as const;
