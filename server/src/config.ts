import path from 'node:path';
import cron from 'node-cron';
import type { Vapid } from './services/push.ts';

const root = path.join(import.meta.dirname, '../..');

export interface Config {
  port: number;
  dataDir: string;
  clientDir: string;
  password: string;
  sessionSecret: string;
  cookieSecure: boolean;
  playwright: boolean;
  /** Cron expression for the price checks. */
  checkSchedule: string;
  /** null = push notifications aren't set up. */
  vapid: Vapid | null;
}

export function loadConfig(env = process.env): Config {
  const password = env.APP_PASSWORD ?? '';
  const sessionSecret = env.SESSION_SECRET ?? '';
  if (!password) throw new Error('APP_PASSWORD is not set. See .env.example.');
  if (sessionSecret.length < 32) {
    throw new Error('SESSION_SECRET must be at least 32 characters. See .env.example.');
  }
  const checkSchedule = env.CHECK_SCHEDULE || '0 */6 * * *';
  if (!cron.validate(checkSchedule)) {
    throw new Error(`CHECK_SCHEDULE isn't a valid cron expression: ${checkSchedule}`);
  }
  const vapid = {
    subject: env.VAPID_SUBJECT ?? '',
    publicKey: env.VAPID_PUBLIC_KEY ?? '',
    privateKey: env.VAPID_PRIVATE_KEY ?? '',
  };
  const hasKeys = !!(vapid.publicKey || vapid.privateKey);
  if (
    hasKeys &&
    !(vapid.publicKey && vapid.privateKey && /^(https:|mailto:)/.test(vapid.subject))
  ) {
    throw new Error('Set all three VAPID variables, or none. See .env.example.');
  }
  return {
    port: Number(env.PORT || 3090),
    dataDir: env.DATA_DIR || path.join(root, 'data'),
    clientDir: path.join(root, 'client/dist/client/browser'),
    password,
    sessionSecret,
    cookieSecure: env.COOKIE_SECURE !== 'false',
    checkSchedule,
    vapid: hasKeys ? vapid : null,
    playwright: env.PLAYWRIGHT === 'true',
  };
}
