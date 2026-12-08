/**
 * Разовая проверка чата техподдержки (npm run dev:support), сервер запущен.
 */
const BASE = 'http://localhost:3000';
const { io } = require('socket.io-client');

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
let failures = 0;
const ok = (name, cond) => { if (!cond) failures++; console.log(`${cond ? '✅' : '❌'} ${name}`); };
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

(async () => {
  const runId = String(Date.now() % 1000000);
  const email = `sup${runId}@example.com`;

  // Сид менеджера (если его нет — создадим через админа)
  let m = await call('POST', '/api/auth/login', { email: 'manager@ndjs.local', password: 'admin123' });
  if (m.status !== 200) {
    jar.cookie = '';
    const a = await call('POST', '/api/auth/login', { email: 'admin@ndjs.local', password: 'admin123' });
    if (a.status === 200) {
      await call('POST', '/api/admin/users', { email: 'manager@ndjs.local', password: 'admin123', name: 'Mira Manager', role: 'manager' });
      jar.cookie = '';
      await call('POST', '/api/auth/login', { email: 'manager@ndjs.local', password: 'admin123' });
    }
  }

  // Клиент создаёт обращение
  jar.cookie = '';
  await call('POST', '/api/client/register', { email, password: 'secret123', name: 'Соня Сообщение' });
  await call('POST', '/api/auth/login', { email, password: 'secret123' });
  const created = await call('POST', '/api/client/support-requests', { text: 'Помогите отменить бронь' });
  ok(`create обращение → [${created.status}] {id,createdAt,isActive,hasNewMessages}`,
    created.status === 201 && created.json.id && created.json.isActive === true && created.json.hasNewMessages === false);

  const list = await call('GET', '/api/client/support-requests');
  ok(`список обращений клиента → 1 [${list.status}]`, list.status === 200 && list.json.length === 1);

  // ===== WebSocket: клиент в комнате, менеджер пишет через HTTP → событие =====
  // Кука сессии обязательна: join без неё отклоняется (проверка доступа в гейтвее)
  socket = io(BASE, { extraHeaders: { Cookie: jar.cookie } });
  let wsMessage = null;
  socket.on('support-message', (msg) => { wsMessage = msg; });
  socket.on('support-error', (err) => console.log('   WS error:', err));
  socket.emit('subscribeToChat', created.json.id);
  await sleep(600);

  jar.cookie = '';
  await call('POST', '/api/auth/login', { email: 'manager@ndjs.local', password: 'admin123' });
  const mgrList = await call('GET', '/api/manager/support-requests');
  const mgrItem = mgrList.json.find((x) => x.id === created.json.id);
  ok(`список менеджера с client{...} → hasNewMessages=true [${mgrList.status}]`,
    mgrList.status === 200 && mgrItem?.client?.email === email && mgrItem?.hasNewMessages === true);

  const sent = await call('POST', `/api/common/support-requests/${created.json.id}/messages`, { text: 'Добрый день! Бронь можно отменить в разделе «Брони».' });
  ok(`manager отправил сообщение → [${sent.status}] author{name}, id реальный`,
    sent.status === 201 && sent.json.author?.name === 'Mira Manager' && typeof sent.json.id === 'string' && sent.json.id.length === 24);

  await sleep(800);
  ok(`WS: клиент получил support-message в формате ТЗ`,
    wsMessage !== null && wsMessage.text?.includes('Добрый день') && typeof wsMessage.id === 'string' && wsMessage.id.length === 24 && wsMessage.author?.name === 'Mira Manager');
  socket.disconnect();

  // Аноним без сессии к комнате подключиться не может (доступ проверяется)
  const anon = io(BASE);
  let anonError = null;
  anon.on('support-error', (e) => { anonError = e; });
  anon.emit('subscribeToChat', created.json.id);
  await sleep(500);
  ok(`аноним WS join → отвергнут`, anonError !== null);
  anon.disconnect();

  // История сообщений (клиентом)
  jar.cookie = '';
  await call('POST', '/api/auth/login', { email, password: 'secret123' });
  const history = await call('GET', `/api/common/support-requests/${created.json.id}/messages`);
  ok(`история → 2 сообщения с readAt и author.name [${history.status}]`,
    history.status === 200 && history.json.length === 2 && history.json[1].author.name === 'Mira Manager');

  // Непрочитанное: у клиента 1 новое от сотрудника; отмечаем прочитанным
  const unread1 = await call('GET', '/api/client/support-requests');
  ok(`клиент видит hasNewMessages=true`, unread1.json[0].hasNewMessages === true);
  const read = await call('POST', `/api/common/support-requests/${created.json.id}/messages/read`, { createdBefore: new Date().toISOString() });
  ok(`markRead → {success:true} [${read.status}]`, read.status === 200 && read.json.success === true);
  const unread2 = await call('GET', '/api/client/support-requests');
  ok(`после markRead hasNewMessages=false`, unread2.json[0].hasNewMessages === false);
  const history2 = await call('GET', `/api/common/support-requests/${created.json.id}/messages`);
  ok(`readAt проставлен сообщению менеджера`, history2.json[1].readAt !== null && history2.json[0].readAt === null);

  // Клиент пишет → у менеджера появляется непрочитанное
  await call('POST', `/api/common/support-requests/${created.json.id}/messages`, { text: 'Спасибо!' });
  jar.cookie = '';
  await call('POST', '/api/auth/login', { email: 'manager@ndjs.local', password: 'admin123' });
  const mgr2 = await call('GET', '/api/manager/support-requests?isActive=true');
  const item2 = mgr2.json.find((x) => x.id === created.json.id);
  ok(`менеджер видит hasNewMessages=true после ответа клиента`, item2?.hasNewMessages === true);
  const mread = await call('POST', `/api/common/support-requests/${created.json.id}/messages/read`, {});
  ok(`менеджер markRead → [${mread.status}]`, mread.status === 200);

  // Чужой клиент не имеет доступа
  jar.cookie = '';
  const otherEmail = `sup-other${runId}@example.com`;
  await call('POST', '/api/client/register', { email: otherEmail, password: 'secret123', name: 'Чужой Клиент' });
  await call('POST', '/api/auth/login', { email: otherEmail, password: 'secret123' });
  const forbid = await call('GET', `/api/common/support-requests/${created.json.id}/messages`);
  ok(`чужой клиент → 403 [${forbid.status}]`, forbid.status === 403);

  // Закрытие обращения менеджером, дальше писать нельзя
  jar.cookie = '';
  await call('POST', '/api/auth/login', { email: 'manager@ndjs.local', password: 'admin123' });
  const closed = await call('POST', `/api/manager/support-requests/${created.json.id}/close`);
  ok(`closeRequest → [${closed.status}] единый формат`, closed.status === 200 && closed.json.status === 'ok');
  const afterClose = await call('POST', `/api/common/support-requests/${created.json.id}/messages`, { text: 'позже' });
  ok(`после close sendMessage → 400 [${afterClose.status}]`, afterClose.status === 400);
  jar.cookie = '';
  await call('POST', '/api/auth/login', { email, password: 'secret123' });
  const closedList = await call('GET', '/api/client/support-requests?isActive=false');
  ok(`фильтр isActive=false видит закрытое обращение`,
    closedList.status === 200 && Array.isArray(closedList.json) && closedList.json.some((x) => x.id === created.json.id && x.isActive === false));
  if (failures > 0) process.exit(1);
})().catch((e) => { console.error('❌', e); process.exit(1); });
