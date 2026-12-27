const { rateLimitRepository } = require('../repositories/rateLimitRepository');

function createRateLimit({ name, max, windowSeconds }) {
  const keyFor = (req) => `${name}:${req.ip}`;

  async function limit(req, res, next) {
    let usage;
    try {
      usage = await rateLimitRepository.hit(keyFor(req), windowSeconds);
      if (usage.hits === 1) await rateLimitRepository.clearExpired();
    } catch (err) {
      // Losing a customer's request is worse than missing a limit.
      console.error('[rate-limit] skipped', err);
      return next();
    }
    if (usage.hits <= max) return next();
    res.set('Retry-After', String(usage.retry_after));
    return res.status(429).json({ ok: false, error: { message: 'Too many requests' } });
  }

  async function reset(req) {
    try {
      await rateLimitRepository.clear(keyFor(req));
    } catch (err) {
      console.error('[rate-limit] reset failed', err);
    }
  }

  return { limit, reset };
}

const TEN_MINUTES = 10 * 60;
const FIFTEEN_MINUTES = 15 * 60;

const loginLimit = createRateLimit({ name: 'login', max: 10, windowSeconds: FIFTEEN_MINUTES });
// Bookings and quiz answers share one count, since both are requests from the same visitor.
const requestLimit = createRateLimit({ name: 'request', max: 10, windowSeconds: TEN_MINUTES });

module.exports = { loginLimit, requestLimit };
