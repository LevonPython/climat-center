const { pool } = require('./crudRepository');

const rateLimitRepository = {
  async hit(key, windowSeconds, db = pool) {
    const result = await db.query(
      `
      INSERT INTO rate_limits (key, resets_at)
      VALUES ($1, now() + make_interval(secs => $2))
      ON CONFLICT (key) DO UPDATE SET
        hits = CASE WHEN rate_limits.resets_at <= now() THEN 1 ELSE rate_limits.hits + 1 END,
        resets_at = CASE WHEN rate_limits.resets_at <= now() THEN EXCLUDED.resets_at ELSE rate_limits.resets_at END
      RETURNING hits, CEIL(EXTRACT(EPOCH FROM resets_at - now()))::int AS retry_after
    `,
      [key, windowSeconds]
    );
    return result.rows[0];
  },

  async clear(key, db = pool) {
    await db.query('DELETE FROM rate_limits WHERE key = $1', [key]);
  },

  async clearExpired(db = pool) {
    await db.query('DELETE FROM rate_limits WHERE resets_at <= now()', []);
  }
};

module.exports = { rateLimitRepository };
