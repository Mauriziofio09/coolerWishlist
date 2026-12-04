import { sendNotification, WebPushError, type PushSubscription } from 'web-push';
import type { Db } from '../db.ts';

export interface Vapid {
  subject: string;
  publicKey: string;
  privateKey: string;
}

export interface Message {
  title: string;
  body: string;
  /** Opened when the notification is tapped. */
  url: string;
}

/** Sends to all devices that turned notifications on. `vapid` is null if it isn't set up. */
export function createPush(db: Db, vapid: Vapid | null, send = sendNotification) {
  const subscribe = ({ endpoint, keys }: PushSubscription) =>
    db
      .prepare(
        `INSERT INTO push_subscriptions (endpoint, p256dh, auth, created_at) VALUES (?, ?, ?, ?)
         ON CONFLICT (endpoint) DO UPDATE SET p256dh = excluded.p256dh, auth = excluded.auth`,
      )
      .run(endpoint, keys.p256dh, keys.auth, new Date().toISOString());

  const unsubscribe = (endpoint: string) =>
    db.prepare('DELETE FROM push_subscriptions WHERE endpoint = ?').run(endpoint);

  async function sendTo(subscription: PushSubscription, message: Message): Promise<boolean> {
    try {
      await send(subscription, JSON.stringify(message), {
        vapidDetails: vapid!,
        TTL: 24 * 60 * 60,
        timeout: 10_000,
      });
      return true;
    } catch (error) {
      const status = error instanceof WebPushError ? error.statusCode : null;
      const expired = status === 404 || status === 410;
      if (expired) unsubscribe(subscription.endpoint);
      const { host } = new URL(subscription.endpoint);
      console.warn(`Push to ${host} failed${expired ? ', subscription removed' : ''}:`, error);
      return false;
    }
  }

  /** Returns how many devices were reached. Never throws. */
  async function sendToAll(message: Message): Promise<number> {
    if (!vapid) return 0;
    const rows = db
      .prepare<[], { endpoint: string; p256dh: string; auth: string }>(
        'SELECT endpoint, p256dh, auth FROM push_subscriptions',
      )
      .all();
    const results = await Promise.all(
      rows.map(({ endpoint, p256dh, auth }) =>
        sendTo({ endpoint, keys: { p256dh, auth } }, message),
      ),
    );
    return results.filter(Boolean).length;
  }

  return { publicKey: vapid?.publicKey ?? null, subscribe, unsubscribe, sendToAll };
}

export type Push = ReturnType<typeof createPush>;
