# Дипломный проект «Backend-разработка на Node.js»

Бэкенд сайта-агрегатора просмотра и бронирования гостиниц.

ТЗ: https://github.com/netology-code/ndjs-diplom

## Стек

- Node.js
- Nest.js
- MongoDB
- WebSocket

## Модули (план)

1. Пользователи (User: email, passwordHash, name, contactPhone, role=client/admin/manager)
2. Гостиницы и номера (Hotel, HotelRoom с populate на Hotel и флагом isEnabled)
3. Брони (Reservation: пользователь, номер, даты заезда/выезда)
4. Чат техподдержки (SupportRequest, Message, unread-счётчики, WebSocket)
5. WEB API: публичный поиск номеров / API пользователя / API администратора
