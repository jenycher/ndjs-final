/**
 * Разовая проверка аутентификации (npm run dev:auth), сервер должен быть запущен
 */
const BASE = 'http://localhost:3000';
const jar = { cookie: '' };

async function call(method, path, body, useCookie = true) {
  const res = await fetch(BASE + path, {
    method,
    headers: {
      'Content-Type': 'application/json',
      ...(useCookie && jar.cookie ? { Cookie: jar.cookie } : {}),
    },
    body: body ? JSON.stringify(body) : undefined,
  });
  const setCookie = res.headers.get('set-cookie');
  if (setCookie) jar.cookie = setCookie.split(';')[0];
  const text = await res.text();
  let json;
  try { json = JSON.parse(text); } catch { json = text; }
  return { status: res.status, json };
}

let failures = 0;
const ok = (name, cond) => { if (!cond) failures++; console.log(`${cond ? '✅' : '❌'} ${name}`); };
const email = `client${Date.now() % 100000}@example.com`;

(async () => {
  // Регистрация
  const r1 = await call('POST', '/api/client/register',
    { email, password: 'secret123', name: 'Тест Клиентов', contactPhone: '+7 900 000-00-00' });
  ok(`register → 200-201 [${r1.status}] поля id/email/name`, r1.status < 300 && r1.json.id && r1.json.name === 'Тест Клиентов');

  // Повторная регистрация → 400
  const r2 = await call('POST', '/api/client/register', { email, password: 'secret123', name: 'Друг' });
  ok(`повторный email → 400 [${r2.status}]`, r2.status === 400);

  // Неверный пароль → 401
  const r3 = await call('POST', '/api/auth/login', { email, password: 'WRONG' });
  ok(`неверный пароль → 401 [${r3.status}]`, r3.status === 401);

  // Несуществующий email → 401
  const r4 = await call('POST', '/api/auth/login', { email: 'nobody@example.com', password: 'x' });
  ok(`несуществующий email → 401 [${r4.status}]`, r4.status === 401);

  // Логин → 200 + кука сессии
  const r5 = await call('POST', '/api/auth/login', { email, password: 'secret123' });
  ok(`login → 200 [${r5.status}] без passwordHash`, r5.status === 200 && r5.json.email === email && !JSON.stringify(r5.json).includes('passwordHash'));

  // Сессия работает (служебный эндпоинт отвечает в едином формате {status,data})
  const r6 = await call('GET', '/api/auth/session');
  ok(`сессия с куки → 200, {status:'ok',data} [${r6.status}]`,
    r6.status === 200 && r6.json.status === 'ok' && r6.json.data.email === email);

  // Админ-эндпоинты клиенту закрыты → 403
  const r7 = await call('GET', '/api/admin/users');
  ok(`/api/admin/users клиентом → 403 [${r7.status}]`, r7.status === 403);

  // Выход
  const r8 = await call('POST', '/api/auth/logout');
  ok(`logout → 200 [${r8.status}]`, r8.status === 200);

  // После выхода сессия мертва
  const r9 = await call('GET', '/api/auth/session');
  ok(`после logout сессия → 401 [${r9.status}]`, r9.status === 401);

  // Создаём пользователя клиентом-без-прав → 401 на admin-создание
  const r10 = await call('POST', '/api/admin/users', { email: 'adm@example.com', password: 'x', name: 'n', role: 'admin' });
  ok(`POST /api/admin/users не-аутентифицированным → 401 [${r10.status}]`, r10.status === 401);
  if (failures > 0) process.exit(1);
})().catch((e) => { console.error('❌', e); process.exit(1); });
