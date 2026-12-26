const { closePool, query } = require('../src/config/db');
const { rateLimitRepository } = require('../src/repositories/rateLimitRepository');
const { setupApi } = require('./helpers/api');
const { requireDatabaseUrl } = require('./helpers/db');

const MAX = 10;
const BOOKING = { user_name: 'Ani', phone: '+37494000000' };
const QUIZ = { answers_json: { problem: 'Not cooling' } };

if (!requireDatabaseUrl()) {
  test.skip('rate limits require DATABASE_URL', () => {});
} else {
  describe('rate limits', () => {
    let api;

    beforeAll(async () => {
      api = await setupApi();
    });

    beforeEach(() => query('TRUNCATE TABLE rate_limits', []));

    afterAll(async () => {
      await closePool();
    });

    const from = (ip, path, data) => api.anon.post(path).set('X-Forwarded-For', ip).send(data);
    const signIn = (ip, password) => from(ip, '/api/auth/login', { username: 'admin', password });

    async function repeat(times, action) {
      const statuses = [];
      for (let i = 0; i < times; i += 1) statuses.push((await action()).status);
      return statuses;
    }

    test('stops password guessing, even with the right password at the end', async () => {
      expect(new Set(await repeat(MAX, () => signIn('203.0.113.1', 'wrong')))).toEqual(new Set([401]));

      const blocked = await signIn('203.0.113.1', 'admin12345');
      expect(blocked.status).toBe(429);
      expect(blocked.body.ok).toBe(false);
      expect(Number(blocked.headers['retry-after'])).toBeGreaterThan(0);

      expect((await signIn('203.0.113.2', 'admin12345')).status).toBe(200);
    });

    test('signing in clears earlier mistakes', async () => {
      await repeat(MAX - 1, () => signIn('203.0.113.3', 'wrong'));
      expect((await signIn('203.0.113.3', 'admin12345')).status).toBe(200);
      expect((await signIn('203.0.113.3', 'wrong')).status).toBe(401);
    });

    test('bookings and quiz answers share one limit per visitor', async () => {
      const ip = '203.0.113.4';
      expect(new Set(await repeat(MAX / 2, () => from(ip, '/api/bookings', BOOKING)))).toEqual(new Set([201]));
      expect(new Set(await repeat(MAX / 2, () => from(ip, '/api/quiz-submissions', QUIZ)))).toEqual(new Set([201]));

      expect((await from(ip, '/api/bookings', BOOKING)).status).toBe(429);
      expect((await from(ip, '/api/quiz-submissions', QUIZ)).status).toBe(429);
      expect((await from('203.0.113.5', '/api/bookings', BOOKING)).status).toBe(201);
    });

    test('an address the visitor adds in front of their own changes nothing', async () => {
      await repeat(MAX, () => signIn('203.0.113.6', 'wrong'));
      expect((await signIn('198.51.100.9, 203.0.113.6', 'wrong')).status).toBe(429);
    });

    test('the count starts again when the time is up', async () => {
      await repeat(MAX + 1, () => signIn('203.0.113.7', 'wrong'));
      await query("UPDATE rate_limits SET resets_at = now() - interval '1 second'", []);
      expect((await signIn('203.0.113.7', 'wrong')).status).toBe(401);
    });

    test('a request still gets through when counting fails', async () => {
      const hit = jest.spyOn(rateLimitRepository, 'hit').mockRejectedValue(new Error('relation does not exist'));
      const log = jest.spyOn(console, 'error').mockImplementation(() => {});
      expect((await from('203.0.113.8', '/api/bookings', BOOKING)).status).toBe(201);
      hit.mockRestore();
      log.mockRestore();
    });
  });
}
