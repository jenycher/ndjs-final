/**
 * Разовая проверка UsersService на живой Mongo (npm run dev:users)
 */
const { NestFactory } = require('@nestjs/core');
const { AppModule } = require('./dist/app.module');
const { UsersService } = require('./dist/users/users.service');

(async () => {
  const app = await NestFactory.createApplicationContext(AppModule, { logger: ['error', 'warn'] });
  const users = app.get(UsersService);

  const email = `client2${Date.now() % 100000}@example.com`;
  const created = await users.create({
    email,
    passwordHash: 'hash123',
    name: 'Пётр Клиентов',
    contactPhone: '+7 911 555-66-77',
  });
  console.log('create →', created.email, '| role:', created.role);

  const byId = await users.findById(created._id.toString());
  console.log('findById →', byId.name);

  const byEmail = await users.findByEmail(email);
  console.log('findByEmail →', byEmail ? byEmail.email : 'null');

  const byName = await users.findAll({ limit: 10, offset: 0, email: '', name: 'КЛИЕНТ', contactPhone: '' });
  console.log('findAll name=КЛИЕНТ (частично, регистронезависимо) →', byName.map((u) => u.email).join(', '));

  const byPhone = await users.findAll({ limit: 10, offset: 0, email: '', name: '', contactPhone: '911' });
  console.log('findAll contactPhone=911 →', byPhone.map((u) => u.email).join(', '));

  try {
    await users.findById('000000000000000000000000');
  } catch (e) {
    console.log('findById несуществующего →', e.name, ':', e.message);
  }

  await app.close();
})().catch((e) => { console.error('❌', e.message); process.exit(1); });
