# Как проверить проект вручную

Пошаговая инструкция для ручной проверке бэкенда агрегатора гостиниц.

## Шаг 0. Что нужно

- Docker Desktop запущен (иконка кита в трее)
- Терминал Git Bash
- Локальная MongoDB доступна на `127.0.0.1:27017`
  (например, контейнер `library-mongo`; иначе поднимите свою — см. шаг про Docker)

## Шаг 1. Запуск проекта

```bash
cd <папка проекта>
npm install
npm run build
```

Создайте файл `.env` (список переменных — в `.env-example`):

```bash
cp .env-example .env
```

и заполните, например:

```
HTTP_PORT=3000
MONGO_URL=mongodb://127.0.0.1:27017/ndjs-final
```

> Если ваша MongoDB с авторизацией (контейнер `library-mongo` из другого проекта),
> строка выглядит так:
> `mongodb://admin:secretpassword@127.0.0.1:27017/ndjs-final?authSource=admin`

Создайте стартовых пользователей и запустите сервер:

```bash
npm run seed    # → admin@ndjs.local и manager@ndjs.local, пароль у обоих: admin123
npm start       # сервер на http://localhost:3000
```

Увидите `Nest application successfully started` — сервер работает, терминал не закрывайте.

## Шаг 2. Быстрый автотест (проще всего)

В **втором** терминале по очереди:

```bash
npm run dev:auth          # регистрация/вход/сессии
npm run dev:users-api     # роли admin/manager, управление пользователями
npm run dev:hotels        # гостиницы, номера, картинки (multipart)
npm run dev:reservations  # брони, пересечение дат, клиент/менеджер
npm run dev:support       # чат поддержки: unread, markRead, close, WebSocket
```

Каждая проверка печатает ✅ или ❌. Скрипт завершается ненулевым кодом, если есть хоть один ❌.

## Шаг 3. Проверка руками в терминале

```bash
# войти админом (кука сохранится в cookies.txt)
curl -c cookies.txt -X POST http://localhost:3000/api/auth/login \
  -H "Content-Type: application/json" \
  -d '{"email":"admin@ndjs.local","password":"admin123"}'

# создать гостиницу
curl -b cookies.txt -X POST http://localhost:3000/api/admin/hotels \
  -H "Content-Type: application/json" -d '{"title":"Моя гостиница","description":"Тест"}'

# взять id гостиницы
HOTEL=$(curl -b cookies.txt "http://localhost:3000/api/admin/hotels?limit=100" \
  | node -e "process.stdin.on('data',d=>console.log(JSON.parse(d).at(-1).id))")

# создать номер (картинки необязательны)
curl -b cookies.txt -X POST http://localhost:3000/api/admin/hotel-rooms \
  -F "description=Люкс" -F "hotelId=$HOTEL"

# анонимный публичный поиск номеров (без cookies.txt!)
curl "http://localhost:3000/api/common/hotel-rooms?hotel=$HOTEL"
```

### Сценарий клиента

```bash
# выйти из админа и создать клиента
# (ВАЖНО: логин/регистрация доступны только не аутентифицированным — ТЗ 2.3)
rm cookies.txt
curl -c cookies.txt -X POST http://localhost:3000/api/client/register \
  -H "Content-Type: application/json" \
  -d '{"email":"ja@test.local","password":"1234","name":"Я Клиент"}'

curl -b cookies.txt -X POST http://localhost:3000/api/auth/login \
  -H "Content-Type: application/json" -d '{"email":"ja@test.local","password":"1234"}'

# забронировать номер (ROOM — id номера из ответа выше);
# проверка пересечения дат: повторный запрос на те же даты вернёт 400 «Номер занят»
ROOM=<вставьте id номера>
curl -b cookies.txt -X POST http://localhost:3000/api/client/reservations \
  -H "Content-Type: application/json" \
  -d "{\"hotelRoom\":\"$ROOM\",\"startDate\":\"$(date -d tomorrow +%F)\",\"endDate\":\"$(date -d '+2 days' +%F)\"}"

curl -b cookies.txt http://localhost:3000/api/client/reservations   # список своих броней
```

### Сценарий чата с поддержкой

```bash
curl -b cookies.txt -X POST http://localhost:3000/api/client/support-requests \
  -H "Content-Type: application/json" -d '{"text":"Как отменить бронь?"}'

# выйти, войти менеджером, ответить
rm cookies.txt
curl -c cookies.txt -X POST http://localhost:3000/api/auth/login \
  -H "Content-Type: application/json" -d '{"email":"manager@ndjs.local","password":"admin123"}'
curl -b cookies.txt http://localhost:3000/api/manager/support-requests   # обращение с client{...}

# отправить сообщение в обращение <ID-обращения>
curl -b cookies.txt -X POST http://localhost:3000/api/common/support-requests/<ID>/messages \
  -H "Content-Type: application/json" -d '{"text":"Отменить можно в разделе Брони"}'

# вернуться под клиентом и посмотреть историю: у сообщений менеджера будет readAt
curl -c cookies.txt -X POST http://localhost:3000/api/auth/login \
  -H "Content-Type: application/json" -d '{"email":"ja@test.local","password":"1234"}'
curl -b cookies.txt http://localhost:3000/api/common/support-requests/<ID>/messages
```

### WebSocket (ТЗ 2.5.7)

Через socket.io-клиент: подключиться с сессионной cookie, команда

```
socket.emit('subscribeToChat', <ID-обращения>)
```

→ события `support-message` на каждое новое сообщение в обращении.
Подписаться может только владелец обращения либо manager/admin (аноним получает `support-error`).

## Шаг 4. Проверка через Docker (как эксперт)

Остановите сервер из шага 1 (`Ctrl+C`), затем:

```bash
docker compose up --build
```

Поднимется контейнер приложения + собственная MongoDB (healthcheck: mongo сначала `Healthy`)
на http://localhost:3000. Внутри compose используется `mongodb://mongo:27017/ndjs-final`
— это отдельная база от локальной, пользователи из `npm run seed` в ней отсутствуют.
Погасить: `docker compose down`.

## Если что-то не получилось

| Симптом | Причина/решение |
|---|---|
| MongoDB connection error | Docker не запущен или нет Mongo на 27017: `docker ps` |
| Порт 3000 занят | `netstat -ano \| grep :3000` + `taskkill //F //PID <PID>` |
| 401 на admin-запросах | кука не подставилась: проверьте `-b cookies.txt` и, что сделали `login` последним |
| 403 на `login`/`register` | вы уже вошли: сделайте `rm cookies.txt` (выход) — это ТЗ 2.3.1 |
| «Не указан hotelId» в Postman | Body → form-data (не raw); Key ровно `hotelId`; убрать ручной Header `Content-Type` |
| ❌ в автотестах | пришлите вывод скрипта — по нему легко локализовать проблему |
