import express from 'express';
import cors from 'cors';
import helmetImport from 'helmet';
import cookieParser from 'cookie-parser';
import fs from 'node:fs';
import path from 'node:path';
import { config } from './config.js';
import { connectDb } from './db.js';
import authRoutes from './routes/auth.js';
import publicRoutes from './routes/public.js';
import meRoutes from './routes/me.js';
import adminRoutes from './routes/admin.js';
import opsRoutes from './routes/ops.js';
import { HttpError } from './lib/util.js';
import type { NextFunction, Request, RequestHandler, Response } from 'express';
import type { HelmetOptions } from 'helmet';

// Vercel's type check can resolve helmet to its CommonJS types; this works with either set.
const helmet = ((helmetImport as any).default ?? helmetImport) as (options?: HelmetOptions) => RequestHandler;

export function createApp() {
  const app = express();
  app.disable('x-powered-by');
  app.set('trust proxy', 1);

  app.use(helmet({ crossOriginResourcePolicy: { policy: 'same-site' }, contentSecurityPolicy: false }));
  app.use(
    cors({
      origin: (origin, cb) => {
        if (!origin || config.siteOrigins.includes(origin) || config.env !== 'production') return cb(null, true);
        cb(new Error('Not allowed by CORS'));
      },
      credentials: true,
    }),
  );
  app.use(express.json({ limit: '1mb' }));
  app.use(cookieParser());

  /* API */
  app.get('/api/v1/health', (_req, res) => res.json({ ok: true, time: new Date().toISOString(), env: config.env }));
  // Vercel never runs server.ts, so connect on demand (connectDb returns at once when already connected).
  app.use('/api/v1', async (_req, _res, next) => {
    await connectDb();
    next();
  });
  app.use('/api/v1/auth', authRoutes);
  app.use('/api/v1/public', publicRoutes);
  app.use('/api/v1', meRoutes);
  app.use('/api/v1/admin', adminRoutes);
  app.use('/api/v1/admin', opsRoutes);

  app.use('/api', (_req, res) => res.status(404).json({ error: 'not_found', message: 'API route not found' }));

  /* Bible Reader static files at /bible/ (built from ../bible-reader) */
  const bibleDir = config.bibleDist;
  if (fs.existsSync(bibleDir)) {
    // '/bible/' is the reader (iframe src); '/bible' without the slash falls through to the Angular shell,
    // whose /bible route embeds the reader. redirect:false stops static from turning '/bible' into '/bible/'.
    app.use('/bible', express.static(bibleDir, { index: 'index.html', maxAge: '1h', redirect: false }));
    app.get('/bible/*splat', (_req, res) => res.sendFile(path.join(bibleDir, 'index.html')));
  } else {
    app.get(['/bible', '/bible/'], (_req, res) => res.status(503).type('text/plain').send('Bible Reader is not built yet. Run: cd bible-reader && npm install && npm run build'));
  }

  /* Built Angular app, when present (apps/web/dist/browser) */
  const webDir = path.resolve(config.apiRoot, '../web/dist/web/browser');
  if (fs.existsSync(webDir)) {
    app.use(express.static(webDir, { index: 'index.html' }));
    app.get(/^\/(?!api\/|bible\/).*/, (_req, res) => res.sendFile(path.join(webDir, 'index.html')));
  }

  /* errors */
  app.use((err: unknown, req: Request, res: Response, _next: NextFunction) => {
    if (err instanceof HttpError) {
      return res.status(err.status).json({ error: err.code ?? 'error', message: err.message, fields: err.details });
    }
    if ((err as { code?: number }).code === 11000) {
      return res.status(409).json({ error: 'conflict', message: 'That record already exists' });
    }
    console.error('[error]', req.method, req.url, err);
    res.status(500).json({ error: 'server_error', message: 'Something went wrong. Please try again.' });
  });

  return app;
}

// Vercel uses this file as the function entry and needs a default export.
export default createApp();
