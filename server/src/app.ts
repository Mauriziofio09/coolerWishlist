import path from 'node:path';
import express, { type ErrorRequestHandler, type RequestHandler } from 'express';
import { createAuth } from './auth.ts';
import type { Config } from './config.ts';
import type { Db } from './db.ts';
import { alertRoutes } from './routes/alerts.ts';
import { itemRoutes } from './routes/items.ts';
import type { download } from './scraper/fetchers/http.ts';
import type { Scrape } from './scraper/index.ts';
import type { Alerts } from './services/alerts.ts';
import type { Checker } from './services/checker.ts';
import { createImages, MAX_IMAGE_BYTES } from './services/images.ts';
import type { Items } from './services/items.ts';
import type { Push } from './services/push.ts';

/**
 * Other apps on sibling subdomains count as "same-site", so SameSite=Strict doesn't
 * stop them from sending requests here. Browsers label those requests with this header.
 */
const blockCrossOriginWrites: RequestHandler = (req, res, next) => {
  const site = req.get('Sec-Fetch-Site');
  if (req.method === 'GET' || req.method === 'HEAD' || !site || site === 'same-origin') next();
  else res.status(403).json({ message: 'Cross-origin request blocked.' });
};

const handleError: ErrorRequestHandler = (err, _req, res, next) => {
  if (res.headersSent) return next(err);
  const status = err.status >= 400 && err.status < 500 ? err.status : 500;
  if (status === 500) console.error(err);
  res.status(status).json({ message: status === 500 ? 'Something went wrong.' : err.message });
};

/** Everything that reaches the internet, so tests can replace it. */
export interface Web {
  scrape: Scrape;
  download: typeof download;
}

export interface Services {
  items: Items;
  alerts: Alerts;
  push: Push;
  checker: Checker;
}

export function createApp(config: Config, db: Db, web: Web, services: Services) {
  const { items, alerts, push, checker } = services;
  const app = express();
  const auth = createAuth(config);
  const images = createImages(db, config.dataDir, web.download);

  app.disable('x-powered-by');
  // Take the client IP from X-Forwarded-For, but only when a local proxy sent it.
  app.set('trust proxy', ['loopback', 'uniquelocal']);
  app.use((_req, res, next) => {
    res.set({
      'X-Content-Type-Options': 'nosniff',
      'X-Frame-Options': 'DENY',
      'Referrer-Policy': 'no-referrer',
    });
    next();
  });

  const api = express.Router();
  api.use(blockCrossOriginWrites, express.json({ limit: '1mb' }));
  api.get('/health', (_req, res) => {
    db.prepare('SELECT 1').get();
    res.json({ status: 'ok' });
  });
  api.post('/login', auth.login);

  // Everything below needs a session.
  api.use(auth.requireSession);
  api.get('/session', (_req, res) => res.sendStatus(204));
  api.post('/logout', auth.logout);
  api.use('/items', itemRoutes(items, images, web.scrape, checker));
  api.get('/checks', (_req, res) => res.json(checker.progress()));
  api.post('/checks', (_req, res) => {
    checker.checkAll().catch(console.error);
    res.status(202).json(checker.progress());
  });
  api.post('/images', express.raw({ type: '*/*', limit: MAX_IMAGE_BYTES }), (req, res) => {
    const name = Buffer.isBuffer(req.body) ? images.save(req.body) : null;
    if (name) res.status(201).json({ imagePath: name });
    else res.status(400).json({ message: 'Choose a JPEG, PNG, WebP, AVIF or GIF image.' });
  });
  api.use('/images', express.static(images.dir, { immutable: true, maxAge: '1y', index: false }));
  api.use(alertRoutes(alerts, push));
  api.use((_req, res) => res.status(404).json({ message: 'Not found.' }));
  app.use('/api', api);

  // The built Angular app. Hashed files never change; everything else is revalidated.
  app.use(
    express.static(config.clientDir, {
      index: false,
      setHeaders: (res, file) => {
        const hashed = /-[A-Z0-9]{8}\.(js|css|woff2)$/.test(file);
        res.setHeader('Cache-Control', hashed ? 'public, max-age=31536000, immutable' : 'no-cache');
      },
    }),
  );
  app.get('/{*path}', (req, res, next) => {
    if (path.extname(req.path)) return next();
    res.set('Cache-Control', 'no-cache').sendFile('index.html', { root: config.clientDir });
  });

  app.use(handleError);
  return app;
}
