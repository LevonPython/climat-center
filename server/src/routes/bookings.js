const express = require('express');
const { body, param, query: queryValidator, validationResult } = require('express-validator');

const { query } = require('../config/db');
const { verifyToken, requireAnyRole } = require('../middleware/auth');
const { requestLimit } = require('../middleware/rateLimit');
const { localizedColumns } = require('../services/localization');
const { notifyNewBooking } = require('../services/requestNotifier');

const bookingsRouter = express.Router();

const WORK_TYPES = ['repair', 'install', 'purchase', 'cleaning', 'other'];
const SERVICE_TITLES = localizedColumns('title')
  .map((column) => `s.${column} AS service_${column}`)
  .join(', ');
// A DATE read as a JavaScript date can land on the day before, so it stays text.
const DATE_TEXT = "to_char(date, 'YYYY-MM-DD') AS date";

bookingsRouter.post(
  '/',
  requestLimit.limit,
  body('user_name').isString().trim().notEmpty().isLength({ max: 200 }),
  body('phone').isString().trim().notEmpty().isLength({ max: 50 }),
  body('service_id').optional({ nullable: true }).isUUID(),
  body('date').optional({ nullable: true }).isISO8601().toDate(),
  body('time').optional({ nullable: true }).matches(/^\d{2}:\d{2}(:\d{2})?$/),
  body('address').optional({ nullable: true }).isString().isLength({ max: 500 }),
  body('problem_description').optional({ nullable: true }).isString().isLength({ max: 5000 }),
  body('work_types').optional().isArray({ max: WORK_TYPES.length }),
  body('work_types.*').isIn(WORK_TYPES),
  body('source_page').optional({ nullable: true }).isString().isLength({ max: 500 }),
  async (req, res, next) => {
    try {
      const errors = validationResult(req);
      if (!errors.isEmpty()) {
        return res.status(400).json({ ok: false, error: { message: 'Invalid payload', details: errors.array() } });
      }

      // Hidden field real visitors never fill in. Bots get the normal answer.
      if (req.body.website) return res.status(201).json({ ok: true, booking: null });

      const { user_name, phone, service_id, date, time, address, problem_description, work_types, source_page } = req.body;
      const result = await query(
        `
        INSERT INTO bookings (user_name, phone, service_id, date, time, address, problem_description, status, work_types, source_page)
        VALUES ($1,$2,$3,$4,$5,$6,$7,'new',$8,$9)
        RETURNING *, ${DATE_TEXT},
          (SELECT COALESCE(title_hy, title_ru, title_en, title_ar) FROM services WHERE services.id = service_id) AS service_title
      `,
        [
          user_name,
          phone,
          service_id || null,
          date || null,
          time || null,
          address || null,
          problem_description || null,
          work_types || [],
          source_page || null
        ]
      );

      const booking = result.rows[0];
      await notifyNewBooking(booking);

      return res.status(201).json({ ok: true, booking });
    } catch (err) {
      return next(err);
    }
  }
);

bookingsRouter.get(
  '/',
  verifyToken,
  requireAnyRole(['admin', 'editor']),
  queryValidator('status').optional().isIn(['new', 'in_progress', 'completed', 'cancelled', 'all']),
  queryValidator('limit').optional().isInt({ min: 1, max: 200 }).toInt(),
  queryValidator('offset').optional().isInt({ min: 0 }).toInt(),
  async (req, res, next) => {
    try {
      const errors = validationResult(req);
      if (!errors.isEmpty()) {
        return res.status(400).json({ ok: false, error: { message: 'Invalid query', details: errors.array() } });
      }

      const status = req.query.status || 'all';
      const limit = req.query.limit ?? 50;
      const offset = req.query.offset ?? 0;

      const params = [];
      let whereSql = '';
      if (status !== 'all') {
        params.push(status);
        whereSql = `WHERE b.status = $${params.length}`;
      }

      const count = await query(`SELECT COUNT(*)::int AS total FROM bookings b ${whereSql}`, params);

      const sql = `
        SELECT b.*, ${DATE_TEXT}, ${SERVICE_TITLES}
        FROM bookings b
        LEFT JOIN services s ON s.id = b.service_id
        ${whereSql}
        ORDER BY b.created_at DESC, b.id
        LIMIT $${params.length + 1}
        OFFSET $${params.length + 2}
      `;

      const result = await query(sql, [...params, limit, offset]);
      return res.json({ ok: true, bookings: result.rows, total: count.rows[0].total, limit, offset });
    } catch (err) {
      return next(err);
    }
  }
);

bookingsRouter.put(
  '/:id/status',
  verifyToken,
  requireAnyRole(['admin', 'editor']),
  param('id').isUUID(),
  body('status').isIn(['new', 'in_progress', 'completed', 'cancelled']),
  async (req, res, next) => {
    try {
      const errors = validationResult(req);
      if (!errors.isEmpty()) {
        return res.status(400).json({ ok: false, error: { message: 'Invalid payload', details: errors.array() } });
      }

      const { id } = req.params;
      const { status } = req.body;

      const result = await query('UPDATE bookings SET status = $1 WHERE id = $2 RETURNING *', [status, id]);
      if (result.rowCount === 0) return res.status(404).json({ ok: false, error: { message: 'Not found' } });

      return res.json({ ok: true, booking: result.rows[0] });
    } catch (err) {
      return next(err);
    }
  }
);

module.exports = { bookingsRouter };

