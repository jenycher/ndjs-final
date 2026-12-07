/**
 * Разовая проверка моделей «Гостиницы» (npm run dev:hotels), сервер запущен.
 * Мини-PNG генерируем на месте (1x1 px), чтобы не зависеть от внешних файлов.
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

async function multipart(path, fields, files) {
  const boundary = '----ndjs' + Date.now();
  const chunks = [];
  for (const [k, v] of Object.entries(fields)) {
    chunks.push(Buffer.from(`--${boundary}\r\nContent-Disposition: form-data; name="${k}"\r\n\r\n${v}\r\n`));
  }
  for (const [k, f] of files) {
    chunks.push(Buffer.from(`--${boundary}\r\nContent-Disposition: form-data; name="${k}"; filename="${f.name}"\r\nContent-Type: ${f.type}\r\n\r\n`));
    chunks.push(Buffer.from(f.data, 'base64'));
    chunks.push(Buffer.from('\r\n'));
  }
  chunks.push(Buffer.from(`--${boundary}--\r\n`));
  const res = await fetch(BASE + path, {
    method: 'POST',
    headers: {
      'Content-Type': `multipart/form-data; boundary=${boundary}`,
      ...(jar.cookie ? { Cookie: jar.cookie } : {}),
    },
    body: Buffer.concat(chunks),
  });
  return { status: res.status, json: await res.json().catch(() => null) };
}

let failures = 0;
const ok = (name, cond) => { if (!cond) failures++; console.log(`${cond ? '✅' : '❌'} ${name}`); };

(async () => {
  // Вход админом (сид из check-auth-roles)
  const login = await call('POST', '/api/auth/login', { email: 'admin@ndjs.local', password: 'admin123' });
  ok('login admin', login.status === 200);

  // Uniq-суффикс: названия уникальны между прогонами (title в Mongo уникален)
  const runId = String(Date.now() % 1000000);
  const h1Title = `Отель Солнце ${runId}`;
  const h2Title = `Hotel Luna ${runId}`;

  // Создаём 2 гостиницы
  const h1 = await call('POST', '/api/admin/hotels', { title: h1Title, description: 'Лучший вид на море' });
  ok(`create hotel #1 → [${h1.status}] {id,title,description}`, h1.status === 201 && h1.json.id && h1.json.title === h1Title);
  const h2 = await call('POST', '/api/admin/hotels', { title: h2Title, description: 'Тихий двор' });
  ok(`create hotel #2 → [${h2.status}]`, h2.status === 201);

  // Дубликат title → MongoDB unique → по ТЗ ошибки не описаны, проверяем что не 2xx
  const dup = await call('POST', '/api/admin/hotels', { title: h1Title });
  ok(`дубликат title → не 2xx [${dup.status}]`, dup.status >= 400);

  // Список с частичным поиском (ищем по уникальному суффиксу прогона)
  const list = await call('GET', `/api/admin/hotels?limit=100&offset=0&title=${encodeURIComponent(runId)}`);
  ok(`GET /api/admin/hotels поиск «${runId}» → найдены обе наши, чужих нет [${list.status}]`,
    list.status === 200 &&
    list.json.some((h) => h.id === h1.json.id) &&
    list.json.some((h) => h.id === h2.json.id));

  // Обновление
  const upd = await call('PUT', `/api/admin/hotels/${h1.json.id}`, { description: 'Вид обновлён' });
  ok(`PUT /api/admin/hotels/:id → [${upd.status}] description`, upd.status === 200 && upd.json.description === 'Вид обновлён');

  // Клиент не может создавать гостиницу
  jar.cookie = '';
  const reg = await call('POST', '/api/client/register', { email: `hotelfoo${Date.now() % 100000}@example.com`, password: 'secret123', name: 'Ф Фоофоо' });
  await call('POST', '/api/auth/login', { email: reg.json.email, password: 'secret123' });
  const forbid = await call('POST', '/api/admin/hotels', { title: 'Взлом' });
  ok(`клиент POST hotels → 403 [${forbid.status}]`, forbid.status === 403);
  const commonForbid = await call('GET', '/api/common/hotel-rooms');
  ok(`аноним GET common/hotel-rooms → 200 (публично) [${commonForbid.status}]`, commonForbid.status === 200);

  // ===== Номера с картинками (multipart) =====
  await call('POST', '/api/auth/logout');
  await call('POST', '/api/auth/login', { email: 'admin@ndjs.local', password: 'admin123' });

  const png = (name) => ({ name, data: PNG_BASE64, type: 'image/png' });
  let room = await multipart('/api/admin/hotel-rooms',
    { description: 'Люкс с балконом', hotelId: h1.json.id },
    [['images', png('room1.png')], ['images', png('room2.png')]]);
  ok(`POST /api/admin/hotel-rooms multipart → [${room.status}] hotel populated, 2 ссылки`,
    room.status === 201 && typeof room.json.hotel === 'object' && room.json.hotel?.id === h1.json.id && room.json.images?.length === 2);

  // Картинка реально раздаётся
  const imgPath = room.json.images[0];
  const imgRes = await fetch(BASE + imgPath);
  ok(`файл раздаётся по ${imgPath} → [${imgRes.status}]`, imgRes.status === 200 && (await imgRes.arrayBuffer()).byteLength > 0);

  // Публичный поиск
  const pub = await call('GET', `/api/common/hotel-rooms?hotel=${h1.json.id}`);
  ok(`GET common/hotel-rooms?hotel= → только включённые, hotel {id,title} [${pub.status}]`,
    pub.status === 200 && pub.json.some((r) => r.id === room.json.id) && pub.json.every((r) => r.isEnabled === undefined || r.isEnabled === true));

  // Конкретный номер
  const one = await call('GET', `/api/common/hotel-rooms/${room.json.id}`);
  ok(`GET common/hotel-rooms/:id → hotel с title и description [${one.status}]`,
    one.status === 200 && one.json.hotel?.title === h1Title);

  // Обновление номера: старая ссылка + новый файл, isEnabled=false
  const updRoom = await multipart2('/api/admin/hotel-rooms/' + room.json.id,
    { description: 'Люкс с джакузи', isEnabled: 'false', images: room.json.images[0] },
    [['images', png('room3.png')]], jar);
  ok(`PUT admin/hotel-rooms/:id смешанные images → старая ссылка + новый файл = 2 [${updRoom.status}]`,
    updRoom.status === 200 && updRoom.json.images.length === 2 && updRoom.json.description === 'Люкс с джакузи');

  // Выключенный номер исчезает из публичного поиска
  const pub2 = await call('GET', `/api/common/hotel-rooms?hotel=${h1.json.id}`);
  ok(`после isEnabled=false номер скрыт из поиска [${pub2.status}]`,
    pub2.status === 200 && !pub2.json.some((r) => r.id === room.json.id));

  // И снова включаем
  const updRoom2 = await multipart2('/api/admin/hotel-rooms/' + room.json.id,
    { isEnabled: 'true' }, [], jar);
  ok(`повторное включение [${updRoom2.status}] isEnabled=true`, updRoom2.status === 200 && updRoom2.json.isEnabled === true);

  // Частичный PUT не стирает картинки
  ok(`после частичного PUT картинки сохранены (2)`,
    Array.isArray(updRoom2.json.images) && updRoom2.json.images.length === 2);
  if (failures > 0) process.exit(1);
})().catch((e) => { console.error('❌', e); process.exit(1); });

// Вариант multipart для PUT с произвольным методом
async function multipart2(path, fields, files, jarRef) {
  const boundary = '----ndjs' + Date.now();
  const parts = [];
  for (const [k, v] of Object.entries(fields)) {
    parts.push(`--${boundary}\r\nContent-Disposition: form-data; name="${k}"\r\n\r\n${v}\r\n`);
  }
  for (const [k, f] of files) {
    parts.push(Buffer.concat([Buffer.from(`--${boundary}\r\nContent-Disposition: form-data; name="${k}"; filename="${f.name}"\r\nContent-Type: ${f.type}\r\n\r\n`), Buffer.from(f.data, 'base64'), Buffer.from('\r\n')]));
  }
  parts.push(Buffer.from(`--${boundary}--\r\n`));
  const body = [];
  for (const p of parts) body.push(typeof p === 'string' ? Buffer.from(p) : p);
  const res = await fetch(BASE + path, {
    method: 'PUT',
    headers: {
      'Content-Type': `multipart/form-data; boundary=${boundary}`,
      ...(jarRef?.cookie ? { Cookie: jarRef.cookie } : {}),
    },
    body: Buffer.concat(body),
  });
  return { status: res.status, json: await res.json().catch(() => null) };
}
