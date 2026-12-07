/**
 * Разовая проверка управления пользователями (npm run dev:users-api), сервер запущен.
 * Создаёт admin/manager через UsersService, затем проверяет HTTP.
 */
const BASE = 'http://localhost:3000';
const { NestFactory } = require('@nestjs/core');
const { AppModule } = require('./dist/app.module');
const { UsersService } = require('./dist/users/users.service');
const bcrypt = require('bcryptjs');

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

(async () => {
  const app = await NestFactory.createApplicationContext(AppModule, { logger: ['error', 'warn'] });
  const users = app.get(UsersService);
  const hash = await bcrypt.hash('admin123', 10);
  if (!(await users.findByEmail('admin@ndjs.local'))) {
    await users.create({ email: 'admin@ndjs.local', passwordHash: hash, name: 'Ada Admin', role: 'admin' });
  }
  if (!(await users.findByEmail('manager@ndjs.local'))) {
    await users.create({ email: 'manager@ndjs.local', passwordHash: hash, name: 'Mira Manager', role: 'manager' });
  }
  await app.close();
  ok('seed admin/manager', true);

  // Логин админом
  let r = await call('POST', '/api/auth/login', { email: 'admin@ndjs.local', password: 'admin123' });
  ok(`login admin → 200 [${r.status}] формат по ТЗ {email,name,contactPhone}`, r.status === 200 && r.json.email === 'admin@ndjs.local' && !('role' in r.json));

  r = await call('POST', '/api/admin/users', {
    email: `man${Date.now() % 100000}@example.com`, password: 'secret123',
    name: 'Новый Менеджер', role: 'manager',
  });
  ok(`admin создаёт manager → 200 [${r.status}]`, r.status < 300 && r.json.role === 'manager');

  r = await call('GET', '/api/admin/users?limit=5&offset=0&name=менеджер');
  ok(`GET /api/admin/users поиск → список [${r.status}]`, r.status === 200 && Array.isArray(r.json) && r.json.every((u) => !u.passwordHash));

  r = await call('POST', '/api/auth/logout');
  ok(`logout admin [${r.status}]`, r.status === 200);

  // Логин менеджером: админ-роут → 403
  await call('POST', '/api/auth/login', { email: 'manager@ndjs.local', password: 'admin123' });
  r = await call('GET', '/api/admin/users');
  ok(`manager на /api/admin/users → 403 [${r.status}]`, r.status === 403);
  r = await call('GET', '/api/manager/users?limit=3&offset=0&email=example');
  ok(`manager на /api/manager/users → 200 [${r.status}]`, r.status === 200 && Array.isArray(r.json));
  if (failures > 0) process.exit(1);
})().catch((e) => { console.error('❌', e); process.exit(1); });
