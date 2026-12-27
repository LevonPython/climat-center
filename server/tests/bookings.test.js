const request = require('supertest');

const { createApp } = require('../src/app');
const { closePool } = require('../src/config/db');
const { withTestDb, runMigrations, truncateAll, ensureAdminUser, requireDatabaseUrl } = require('./helpers/db');

const dbUrl = requireDatabaseUrl();
if (!dbUrl) {
  test.skip('bookings requires DATABASE_URL', () => {});
} else {
  describe('bookings', () => {
    const app = createApp();
    let token;
    let serviceId;

    beforeAll(async () => {
      process.env.JWT_SECRET = process.env.JWT_SECRET || 'test_secret';
      await withTestDb(async (client) => {
        await client.query('BEGIN');
        await runMigrations(client);
        await truncateAll(client);
        await ensureAdminUser(client, 'admin', 'admin12345');
        const svc = await client.query(
          `INSERT INTO services (type, title_ru, is_active) VALUES ('repair','Ремонт кондиционеров', TRUE) RETURNING id`
        );
        serviceId = svc.rows[0].id;
        await client.query('COMMIT');
      });

      const login = await request(app).post('/api/auth/login').send({ username: 'admin', password: 'admin12345' });
      token = login.body.token;
    });

    afterAll(async () => {
      await closePool();
    });

    test('POST /api/bookings creates booking', async () => {
      const res = await request(app)
        .post('/api/bookings')
        .send({ user_name: 'Ivan', phone: '+79990000000', service_id: serviceId, address: 'Moscow' });
      expect(res.status).toBe(201);
      expect(res.body.ok).toBe(true);
      expect(res.body.booking.status).toBe('new');
    });

    test('GET /api/bookings requires auth', async () => {
      const res = await request(app).get('/api/bookings');
      expect(res.status).toBe(401);
    });

    test('POST /api/bookings stores work types and the page it came from', async () => {
      const res = await request(app)
        .post('/api/bookings')
        .send({ user_name: 'Ani', phone: '+37494000000', work_types: ['repair', 'other'], source_page: '/usluga/remont' });
      expect(res.status).toBe(201);
      expect(res.body.booking.work_types).toEqual(['repair', 'other']);
      expect(res.body.booking.source_page).toBe('/usluga/remont');
    });

    test('POST /api/bookings rejects an unknown work type', async () => {
      const res = await request(app)
        .post('/api/bookings')
        .send({ user_name: 'Ani', phone: '+37494000000', work_types: ['hacking'] });
      expect(res.status).toBe(400);
    });

    test('POST /api/bookings quietly ignores a filled honeypot', async () => {
      const before = await request(app).get('/api/bookings?status=all&limit=200').set('Authorization', `Bearer ${token}`);
      const res = await request(app)
        .post('/api/bookings')
        .send({ user_name: 'Bot', phone: '+37494000000', website: 'https://spam.example' });
      expect(res.status).toBe(201);
      expect(res.body.booking).toBeNull();
      const after = await request(app).get('/api/bookings?status=all&limit=200').set('Authorization', `Bearer ${token}`);
      expect(after.body.bookings.length).toBe(before.body.bookings.length);
    });

    test('GET /api/bookings shows the chosen service, day and time', async () => {
      const created = await request(app)
        .post('/api/bookings')
        .send({ user_name: 'Lilit', phone: '+37494000001', service_id: serviceId, date: '2027-01-15', time: '14:30' });
      expect(created.status).toBe(201);

      const res = await request(app).get('/api/bookings?status=all&limit=200').set('Authorization', `Bearer ${token}`);
      const booking = res.body.bookings.find((item) => item.id === created.body.booking.id);
      expect(booking.service_title_ru).toBe('Ремонт кондиционеров');
      expect(booking.date).toBe('2027-01-15');
      expect(booking.time).toBe('14:30:00');
    });

    test('GET /api/bookings counts every match, not only the page shown', async () => {
      const res = await request(app).get('/api/bookings?status=new&limit=1').set('Authorization', `Bearer ${token}`);
      expect(res.body.bookings).toHaveLength(1);
      expect(res.body.total).toBeGreaterThan(1);

      const cancelled = await request(app).get('/api/bookings?status=cancelled').set('Authorization', `Bearer ${token}`);
      expect(cancelled.body.total).toBe(0);
    });

    test('POST /api/bookings rejects text far longer than a real request', async () => {
      const res = await request(app)
        .post('/api/bookings')
        .send({ user_name: 'A'.repeat(201), phone: '+37494000000' });
      expect(res.status).toBe(400);
    });

    test('GET /api/bookings returns bookings for admin', async () => {
      const res = await request(app).get('/api/bookings?status=all').set('Authorization', `Bearer ${token}`);
      expect(res.status).toBe(200);
      expect(res.body.ok).toBe(true);
      expect(Array.isArray(res.body.bookings)).toBe(true);
    });
  });
}

