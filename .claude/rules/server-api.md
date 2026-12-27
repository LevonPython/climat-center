---
paths:
  - "server/src/**/*.js"
  - "server/api/**/*.js"
---

# Server / Express API

Plain JavaScript with CommonJS. No TypeScript or ESM in this workspace.

## Layering
- Existing routes keep inline SQL. Small edits match the file you are in; don't refactor unless asked.
- New resources, and logic shared by more than one route, use layers.
  - Route (`server/src/routes/`): validation, auth, status codes, response shape.
  - Service (`server/src/services/fooService.js`): business rules, no `req` or `res`.
  - Repository (`server/src/repositories/fooRepository.js`): SQL only, with an optional client argument so it can join a transaction. `createCrudRepository` in `crudRepository.js` covers the basics.

## Route shape
Export a named router (`{ fooRouter }`) and mount it under `/api/` in `server/src/app.js`. Admin routes go in `server/src/routes/admin/`, which already applies `verifyToken` and the role check. Use `validateRequest` and `asyncRoute` from `server/src/middleware/validate.js` in new routes; the example below shows the older inline style, which has the same behaviour.

```js
fooRouter.post(
  '/',
  verifyToken,
  requireAnyRole(['admin', 'editor']),
  body('title').isString().trim().notEmpty(),
  async (req, res, next) => {
    try {
      const errors = validationResult(req);
      if (!errors.isEmpty()) {
        return res.status(400).json({ ok: false, error: { message: 'Invalid payload', details: errors.array() } });
      }
      const result = await query('INSERT INTO foo (title) VALUES ($1) RETURNING id, title', [req.body.title]);
      return res.status(201).json({ ok: true, foo: result.rows[0] });
    } catch (err) {
      return next(err);
    }
  }
);
```

- Express 4 does not catch async rejections. Every async handler needs try/catch into `next(err)`.
- Responses are always `{ ok: true, ...data }` or `{ ok: false, error: { message, details? } }`.

## Auth
- Deny by default: every route needs `verifyToken` plus `requireRole` or `requireAnyRole`.
- The intentional public routes are health, `POST /api/auth/login`, `GET /api/services`, `GET /api/content/:lang`, `POST /api/bookings` and `POST /api/quiz-submissions`. Adding to this list is a decision to flag.
- `server/src/middleware/rateLimit.js` limits sign-in, bookings and quiz answers per visitor, counted in Postgres because serverless instances share no memory. A new public write endpoint needs `requestLimit.limit` or its own limit.
- Select explicit columns from `users`. `password_hash` is only read by login and never returned.

## Links
Anything rendered as `href` must go through `safeLink` in `server/src/middleware/validate.js`, so script URLs can't get in. Rich text goes through `server/src/services/contentSanitizer.js` before saving.

## Errors
- `errorHandler` replaces the message of every 5xx with `Internal Server Error`; details stay in the log. To show a message to the client, set a 4xx on the error: `Object.assign(new Error('Text'), { status: 400 })`.
- Don't pre-check uniqueness or references. Let Postgres errors `23505` and `23503` bubble; the handler maps them to 409 and 400.

## Data access
- `{ query, withClient }` from `server/src/config/db.js`. Parameterized `$N` only, never concatenated input.
- Transactions: `withClient` with `BEGIN`, `COMMIT`, `ROLLBACK`, as in `server/src/routes/content.js`.
- List endpoints validate `limit` (maximum 200) and `offset`, as in `server/src/routes/bookings.js`.

## Runtime
- After writes that change public pages, call `triggerRevalidate('content')` or `triggerRevalidate('services')`, fire-and-forget. A new event must be added to `server/src/config/revalidateClient.js` and `client/pages/api/revalidate.ts`.
- Production runs on Vercel through `server/api/index.js`. The filesystem is not persistent and there is no long-lived state; uploads go to Vercel Blob.
- Secrets come from env only. A new variable goes in `server/.env.example` and `deploy/vercel.md`.
