# Дипломный проект «Backend-разработка на Node.js»

Бэкенд сайта-агрегатора просмотра и бронирования гостиниц: публичное API поиска номеров, API клиента (брони, обращения в поддержку), API администратора (гостиницы, номера, пользователи), чат техподдержки с уведомлениями.

ТЗ: https://github.com/netology-code/ndjs-diplom

## Стек

- Node.js 22, NestJS (модульная архитектура)
- MongoDB + Mongoose (`@nestjs/mongoose`)
- Сессии: passport-local + express-session (сессия в памяти), куки
- WebSocket: socket.io — уведомления чата техподдержки
- Оповещения в сервисах чата: EventEmitter
- Загрузка картинок номеров: multer (multipart/form-data)
- docker compose: приложение + MongoDB

## Быстрый старт

```bash
npm install
```

Настройте `.env` (список переменных в `.env-example`, файл с пустыми значениями):

```bash
cp .env-example .env
# затем заполните:
# HTTP_PORT=3000
# MONGO_URL=mongodb://127.0.0.1:27017/ndjs-final
```

Создайте стартовых пользователей (админ и менеджер):

```bash
npm run build
npm run seed    # admin@ndjs.local / admin123, manager@ndjs.local / admin123
npm start       # node dist/main, порт HTTP_PORT
```

Локальная разработка с перекомпиляцией: `npm run start:dev`.

Через Docker (собственная MongoDB внутри compose):

```bash
docker compose up --build
```

## Структура

```
src/
  config/        Конфигурация из переменных окружения (server/mongo/auth)
  common/        Общие хелперы: nonNegInt, единый формат ответов (response.handler/filter)
  users/         Модуль «Пользователи» (User, роли client/admin/manager, частичный поиск)
  auth/          Аутентификация: passport-local, сессия в памяти, Guards ролей
  hotels/        Модуль «Гостиницы» (Hotel, HotelRoom, images, isEnabled)
  reservations/  Модуль «Брони» (Reservation, пересечение интервалов дат)
  support/       Модуль «Чат техподдержки» (SupportRequest, Message, unread-счётчики)
  app.module.ts  Корневой модуль, подключение middlewares сессии
```

### Соглашение о форматах ответов

Форматы ответов эндпоинтов зафиксированы в ТЗ (разделы 2.1–2.5) и возвращаются как описано.
Тела ошибок выравниваются глобальным фильтром в `{ status: 'error', data: {...} }`
(HTTP-коды при этом соответствуют ТЗ). Служебные эндпоинты, не зафиксированные ТЗ
(например, `close` обращения), используют единый формат `{ status: 'ok', data }`
через хелпер `ok()` из `src/common/response.handler.ts`.

## API

### Аутентификация

| Метод | Путь | Доступ | Описание |
|---|---|---|---|
| POST | `/api/client/register` | аноним | Регистрация клиента; дубликат email → 400 |
| POST | `/api/auth/login` | аноним | Вход (куки сессии); неверные данные → 401 |
| POST | `/api/auth/logout` | authenticated | Выход, сессия уничтожается |

### Поиск (публичный)

| Метод | Путь | Доступ | Описание |
|---|---|---|---|
| GET | `/api/common/hotel-rooms?limit&offset&hotel` | аноним | Поиск свободных включённых номеров |
| GET | `/api/common/hotel-rooms/:id` | аноним | Информация о номере (populate hotel) |
| GET | `/api/common/support-requests/:id/messages` | владелец/manager | История сообщений обращения |
| POST | `/api/common/support-requests/:id/messages` | владелец/manager | Отправить сообщение |
| POST | `/api/common/support-requests/:id/messages/read` | владелец/manager | Отметить сообщения прочитанными |

### Клиент

| Метод | Путь | Доступ | Описание |
|---|---|---|---|
| POST | `/api/client/reservations` | client | Создать бронь `{hotelRoom, startDate, endDate}`; пересечение дат → 400 |
| GET | `/api/client/reservations` | client | Список своих броней |
| DELETE | `/api/client/reservations/:id` | client | Отмена своей брони |
| POST/GET | `/api/client/support-requests` | client | Создание/список обращений в поддержку |

### Менеджер

| Метод | Путь | Доступ | Описание |
|---|---|---|---|
| GET | `/api/manager/users` | manager | Список пользователей (частичный поиск по email/name/contactPhone) |
| GET | `/api/manager/reservations/:userId` | manager | Брони конкретного клиента |
| DELETE | `/api/manager/reservations/:id` | manager | Отмена брони клиента |
| GET | `/api/manager/support-requests` | manager | Список обращений (с данными клиента) |
| POST | `/api/manager/support-requests/:id/close` | manager | Закрыть обращение |

### Администратор

| Метод | Путь | Доступ | Описание |
|---|---|---|---|
| POST/GET | `/api/admin/users` | admin | Создание пользователя с ролью / список с поиском |
| POST/GET | `/api/admin/hotels` | admin | Добавление гостиницы / список (фильтр `title`) |
| PUT | `/api/admin/hotels/:id` | admin | Изменение описания гостиницы |
| POST | `/api/admin/hotel-rooms` | admin | Добавление номера: multipart/form-data (`description`, `hotelId`, `images[]`) |
| PUT | `/api/admin/hotel-rooms/:id` | admin | Изменение номера: multipart (`description`, `hotelId`, `isEnabled`, `images[]` — старые ссылки + новые файлы) |

Картинки номеров раздаются с `/api/media/<имя файла>`.

## WebSocket чата техподдержки (ТЗ 2.5.7)

Клиент socket.io подключается к корневому namespace (с сессионной cookie), вызывает команду `subscribeToChat` с payload `chatId` и получает событие `support-message` на каждое новое сообщение в обращении (формат — как сообщения API 2.5.7). Подписаться может только владелец обращения либо manager/admin. Сами сообщения отправляются через HTTP API.

## Проверка вручную (сценарии)

Скрипты прогоняют сквозные сценарии по живому серверу (сервер должен быть запущен):

```bash
npm run dev:users          # сервис «Пользователи»
npm run dev:auth           # регистрация/вход/сессии
npm run dev:users-api      # API управления пользователями (admin/manager)
npm run dev:hotels         # гостиницы, номера, картинки (multipart)
npm run dev:reservations   # брони, пересечение дат, клиент/менеджер
npm run dev:support        # чат поддержки: unread, markRead, close, WS-событие
```
