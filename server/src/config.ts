import path from 'node:path';
import cron from 'node-cron';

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
  return {
    port: Number(env.PORT || 3090),
    dataDir: env.DATA_DIR || path.join(root, 'data'),
    clientDir: path.join(root, 'client/dist/client/browser'),
    password,
    sessionSecret,
    cookieSecure: env.COOKIE_SECURE !== 'false',
    checkSchedule,
    playwright: env.PLAYWRIGHT === 'true',
  };
}
