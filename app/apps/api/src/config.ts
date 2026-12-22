import 'dotenv/config';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const here = path.dirname(fileURLToPath(import.meta.url));
// src/ or dist/ -> apps/api
const apiRoot = path.resolve(here, '..');

export const config = {
  env: process.env['NODE_ENV'] ?? 'development',
  port: Number(process.env['PORT'] ?? 4000),
  mongoUri: process.env['MONGODB_URI'] ?? '',
  jwtAccessSecret: process.env['JWT_ACCESS_SECRET'] ?? 'dev-access-secret-change-me',
  jwtRefreshSecret: process.env['JWT_REFRESH_SECRET'] ?? 'dev-refresh-secret-change-me',
  accessTokenMinutes: Number(process.env['ACCESS_TOKEN_MINUTES'] ?? 15),
  refreshTokenDays: Number(process.env['REFRESH_TOKEN_DAYS'] ?? 30),
  siteOrigins: (process.env['SITE_ORIGIN'] ?? 'http://localhost:4200')
    .split(',')
    .map((s) => s.trim())
    .filter(Boolean),
  smtp: {
    host: process.env['SMTP_HOST'] ?? '',
    port: Number(process.env['SMTP_PORT'] ?? 587),
    user: process.env['SMTP_USER'] ?? '',
    pass: process.env['SMTP_PASS'] ?? '',
    from: process.env['MAIL_FROM'] ?? 'Perfecting Centre Church <no-reply@perfectingsaints.org>',
  },
  vapid: {
    publicKey: process.env['VAPID_PUBLIC_KEY'] ?? '',
    privateKey: process.env['VAPID_PRIVATE_KEY'] ?? '',
    subject: process.env['VAPID_SUBJECT'] ?? 'mailto:admin@perfectingsaints.org',
  },
  turnstileSecret: process.env['TURNSTILE_SECRET'] ?? '',
  bibleDist: path.resolve(apiRoot, process.env['BIBLE_DIST'] ?? '../../../bible-reader/dist'),
  apiRoot,
};

export const isProd = config.env === 'production';
