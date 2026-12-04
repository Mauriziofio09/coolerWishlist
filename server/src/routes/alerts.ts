import { Router } from 'express';
import type { Alerts } from '../services/alerts.ts';
import type { Push } from '../services/push.ts';

/** The notification list, push subscriptions and settings. */
export function alertRoutes(alerts: Alerts, push: Push) {
  const router = Router();

  router.get('/notifications', (_req, res) => {
    res.json(alerts.list());
  });

  router.post('/notifications/read', (req, res) => {
    const itemId: unknown = req.body?.itemId;
    alerts.markRead(typeof itemId === 'number' ? itemId : null);
    res.sendStatus(204);
  });

  router.get('/settings', (_req, res) => {
    res.json({ dropThresholdPercent: alerts.threshold(), pushPublicKey: push.publicKey });
  });

  router.put('/settings', (req, res) => {
    const percent = Number(req.body?.dropThresholdPercent);
    if (!Number.isInteger(percent) || percent < 1 || percent > 99) {
      res.status(400).json({ message: 'Enter a whole number from 1 to 99.' });
      return;
    }
    alerts.setThreshold(percent);
    res.sendStatus(204);
  });

  router.post('/push/subscriptions', (req, res) => {
    const { endpoint, keys } = req.body ?? {};
    const valid =
      [endpoint, keys?.p256dh, keys?.auth].every((value) => typeof value === 'string') &&
      URL.parse(endpoint)?.protocol === 'https:';
    if (!valid) {
      res.status(400).json({ message: "This browser's subscription isn't valid." });
      return;
    }
    push.subscribe({ endpoint, keys });
    res.sendStatus(204);
  });

  router.delete('/push/subscriptions', (req, res) => {
    push.unsubscribe(String(req.body?.endpoint));
    res.sendStatus(204);
  });

  router.post('/push/test', async (_req, res) => {
    const devices = await push.sendToAll({
      title: 'Wishlist',
      body: 'Notifications work.',
      url: '/notifications',
    });
    if (devices) res.json({ devices });
    else res.status(409).json({ message: "The notification couldn't be sent to any device." });
  });

  return router;
}
