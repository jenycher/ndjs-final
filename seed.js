/**
 * Стартовые пользователи для проверки (npm run seed):
 * admin@ndjs.local / admin123 (админ), manager@ndjs.local / admin123 (менеджер).
 * Идемпотентно: существующие пользователи не трогаются.
 */
const { NestFactory } = require('@nestjs/core');
const { AppModule } = require('./dist/app.module');
const { UsersService } = require('./dist/users/users.service');
const bcrypt = require('bcryptjs');

(async () => {
  const app = await NestFactory.createApplicationContext(AppModule, { logger: ['error', 'warn'] });
  const users = app.get(UsersService);
  const hash = await bcrypt.hash('admin123', 10);
  if (!(await users.findByEmail('admin@ndjs.local'))) {
    await users.create({ email: 'admin@ndjs.local', passwordHash: hash, name: 'Ada Admin', role: 'admin' });
    console.log('создан admin@ndjs.local');
  }
  if (!(await users.findByEmail('manager@ndjs.local'))) {
    await users.create({ email: 'manager@ndjs.local', passwordHash: hash, name: 'Mira Manager', role: 'manager' });
    console.log('создан manager@ndjs.local');
  }
  console.log('готово');
  await app.close();
})().catch((e) => { console.error('❌', e.message); process.exit(1); });
