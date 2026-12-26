const path = require('path');
const express = require('express');
const cors = require('cors');
const morgan = require('morgan');

const { errorHandler } = require('./middleware/errorHandler');
const { authRouter } = require('./routes/auth');
const { servicesRouter } = require('./routes/services');
const { bookingsRouter } = require('./routes/bookings');
const { contentRouter } = require('./routes/content');
const { uploadRouter } = require('./routes/upload');
const { quizSubmissionsRouter } = require('./routes/quizSubmissions');
const { pagesRouter, siteRouter, translationsRouter } = require('./routes/site');
const { adminRouter } = require('./routes/admin');

function createApp() {
  const app = express();
  // Vercel and nginx each add one hop, so req.ip is the visitor's address.
  app.set('trust proxy', 1);

  const corsOrigins =
    process.env.CORS_ORIGINS?.split(',')
      .map((s) => s.trim())
      .filter(Boolean) || [];
  app.use(
    cors({
      origin: process.env.NODE_ENV === 'production' ? corsOrigins : true,
      credentials: true
    })
  );
  app.use(express.json({ limit: '1mb' }));
  if (process.env.NODE_ENV !== 'test') {
    app.use(morgan('dev'));
  }

  const uploadDir = process.env.UPLOAD_DIR || 'uploads';
  app.use('/uploads', express.static(path.join(__dirname, '..', uploadDir)));

  app.get('/api/health', (req, res) => {
    res.json({ ok: true, time: new Date().toISOString() });
  });

  app.use('/api/auth', authRouter);
  app.use('/api/services', servicesRouter);
  app.use('/api/bookings', bookingsRouter);
  app.use('/api/content', contentRouter);
  app.use('/api/upload', uploadRouter);
  app.use('/api/quiz-submissions', quizSubmissionsRouter);
  app.use('/api/site', siteRouter);
  app.use('/api/pages', pagesRouter);
  app.use('/api/translations', translationsRouter);
  app.use('/api/admin', adminRouter);

  app.use(errorHandler);
  return app;
}

module.exports = { createApp };

