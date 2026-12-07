/**
 * Разовая проверка броней (npm run dev:reservations), сервер запущен.
 */
const BASE = 'http://localhost:3000';
const PNG_BASE64 =
  'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==';

const jar = { cookie: '' };
async function call(method, path, body) {
  const res = await fetch(BASE + path, {
    method,
    headers: { 'Content-Type': 'application/json', ...(jar.cookie ? { Cookie: jar.cookie } : {}) },
    body: body ? JSON.stringify(body) : undefined,
  });
  const sc = res.headers.get('set-cookie');
  if (sc) jar.cookie = sc.split(';')[0];
  return { status: res.status, json: await res.json().catch(() => null) };
}

async function multipartRoom(description, hotelId) {
  const b = '----ndjsr' + Date.now();
  const chunks = [
    Buffer.from(`--${b}\r\nContent-Disposition: form-data; name="description"\r\n\r\n${description}\r\n`),
    Buffer.from(`--${b}\r\nContent-Disposition: form-data; name="hotelId"\r\n\r\n${hotelId}\r\n`),
    Buffer.from(`--${b}\r\nContent-Disposition: form-data; name="images"; filename="a.png"\r\nContent-Type: image/png\r\n\r\n`),
    Buffer.from(PNG_BASE64, 'base64'),
    Buffer.from(`\r\n--${b}--\r\n`),
  ];
  const res = await fetch(BASE + '/api/admin/hotel-rooms', {
    method: 'POST',
    headers: {
      'Content-Type': `multipart/form-data; boundary=${b}`,
      ...(jar.cookie ? { Cookie: jar.cookie } : {}),
    },
    body: Buffer.concat(chunks),
  });
  return { status: res.status, json: await res.json().catch(() => null) };
}

let failures = 0;
const ok = (name, cond) => { if (!cond) failures++; console.log(`${cond ? '✅' : '❌'} ${name}`); };
const inDays = (n) => {
  const d = new Date();
  d.setDate(d.getDate() + n);
  return d.toISOString().slice(0, 10);
};

(async () => {
  const runId = String(Date.now() % 1000000);
  // Админ: гостиница + включённый номер
  await call('POST', '/api/auth/login', { email: 'admin@ndjs.local', password: 'admin123' });
  const hotel = await call('POST', '/api/admin/hotels', { title: `Резиденция ${runId}`, description: 'Для броней' });
  jar.cookie = '';
  await call('POST', '/api/auth/login', { email: 'admin@ndjs.local', password: 'admin123' });
  const room = await multipartRoom('Номер 101', hotel.json.id);
  ok(`админ создал номер → [${room.status}]`, room.status === 201);

  // Клиент (регистрация доступна только не аутентифицированным — ТЗ 2.3.3)
  const email = `rc${runId}@example.com`;
  jar.cookie = '';
  await call('POST', '/api/client/register', { email, password: 'secret123', name: 'Рома Бронь' });
  await call('POST', '/api/auth/login', { email, password: 'secret123' });

  // 401 не-клиент → 401 без сессии
  jar.cookie = '';
  const unauth = await call('POST', '/api/client/reservations', { hotelRoom: room.json.id, startDate: inDays(1), endDate: inDays(3) });
  ok(`бронь без сессии → 401 [${unauth.status}]`, unauth.status === 401);
  await call('POST', '/api/auth/login', { email, password: 'secret123' });

  // Бронь
  const r1 = await call('POST', '/api/client/reservations', {
    hotelRoom: room.json.id, startDate: inDays(1), endDate: inDays(3),
  });
  ok(`бронь создана → [${r1.status}] формат {startDate,endDate,hotelRoom,hotel}`,
    r1.status === 201 && r1.json.startDate?.startsWith(inDays(1)) && r1.json.hotelRoom?.images?.length === 1 && r1.json.hotel?.title === hotel.json.title);

  // Пересечение → 400
  const r2 = await call('POST', '/api/client/reservations', {
    hotelRoom: room.json.id, startDate: inDays(2), endDate: inDays(4),
  });
  ok(`пересечение дат → 400 [${r2.status}]`, r2.status === 400);

  // Стык интервалов (выезд = заезд) разрешён
  const r3 = await call('POST', '/api/client/reservations', {
    hotelRoom: room.json.id, startDate: inDays(3), endDate: inDays(5),
  });
  ok(`стык интервалов разрешён → [${r3.status}]`, r3.status === 201);

  // endDate <= startDate → 400
  const r4 = await call('POST', '/api/client/reservations', {
    hotelRoom: room.json.id, startDate: inDays(5), endDate: inDays(5),
  });
  ok(`endDate<=startDate → 400 [${r4.status}]`, r4.status === 400);

  // Не существует номер → 404
  const r5 = await call('POST', '/api/client/reservations', {
    hotelRoom: '000000000000000000000000', startDate: inDays(1), endDate: inDays(2),
  });
  ok(`нет номера → 400/404 [${r5.status}]`, r5.status === 400 || r5.status === 404);

  // Список броней текущего пользователя
  const list = await call('GET', '/api/client/reservations');
  ok(`GET /api/client/reservations → 2 брони клиента [${list.status}]`,
    list.status === 200 && list.json.length === 2 && list.json.every((x) => x.hotelRoom && x.hotel));

  // Отмена своей брони
  const del = await call('DELETE', '/api/client/reservations/' + r1.json.id);
  ok(`DELETE своей брони → [${del.status}]`, del.status === 200);
  const list2 = await call('GET', '/api/client/reservations');
  ok(`после отмены осталась 1 бронь [${list2.status}]`, list2.status === 200 && list2.json.length === 1);

  // Отмена несуществующей брони → 400
  const delBad = await call('DELETE', '/api/client/reservations/000000000000000000000000');
  ok(`DELETE чужой/несуществующей → 400 [${delBad.status}]`, delBad.status === 400);

  // ===== Менеджер =====
  // Второй клиент бронирует номер
  const email2 = `rc2${runId}@example.com`;
  jar.cookie = '';
  const reg2 = await call('POST', '/api/client/register', { email: email2, password: 'secret123', name: 'Оля Бронь' });
  const client2Id = reg2.json.id;
  jar.cookie = '';
  await call('POST', '/api/auth/login', { email: email2, password: 'secret123' });
  const r2u = await call('POST', '/api/client/reservations', {
    hotelRoom: room.json.id, startDate: inDays(10), endDate: inDays(12),
  });
  ok(`бронь второго клиента → [${r2u.status}]`, r2u.status === 201);
  const client2resId = r2u.json.id;

  // Клиент 1 не может отменить бронь клиента 2 → 403 (ТЗ 2.2.3)
  jar.cookie = '';
  await call('POST', '/api/auth/login', { email, password: 'secret123' });
  const foreign = await call('DELETE', '/api/client/reservations/' + client2resId);
  ok(`отмена чужой брони клиентом → 403 [${foreign.status}]`, foreign.status === 403);

  // Менеджер видит список броней клиента
  jar.cookie = '';
  await call('POST', '/api/auth/login', { email: 'manager@ndjs.local', password: 'admin123' });
  const mlist = await call('GET', `/api/manager/reservations/${client2Id}`);
  ok(`GET /api/manager/reservations/:userId → 1 бронь [${mlist.status}]`,
    mlist.status === 200 && Array.isArray(mlist.json) && mlist.json.length === 1 && mlist.json[0].id === client2resId);

  // Отмена брони менеджером
  const mdel = await call('DELETE', `/api/manager/reservations/${client2resId}`);
  ok(`DELETE менеджером → [${mdel.status}]`, mdel.status === 200);
  const mdel2 = await call('DELETE', `/api/manager/reservations/${client2resId}`);
  ok(`повторная отмена → 400 [${mdel2.status}]`, mdel2.status === 400);

  // Клиент к менеджерским роутам → 403
  jar.cookie = '';
  await call('POST', '/api/auth/login', { email, password: 'secret123' });
  const mforbid = await call('GET', `/api/manager/reservations/${client2Id}`);
  ok(`клиент на manager-роуте → 403 [${mforbid.status}]`, mforbid.status === 403);
  if (failures > 0) process.exit(1);
})().catch((e) => { console.error('❌', e); process.exit(1); });
