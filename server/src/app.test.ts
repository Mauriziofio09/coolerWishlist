import assert from 'node:assert/strict';
import { mkdtempSync } from 'node:fs';
import type { AddressInfo } from 'node:net';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { after, before, beforeEach, test } from 'node:test';
import type { Server } from 'node:http';
import { createApp } from './app.ts';
import { loadConfig } from './config.ts';
import { openDb } from './db.ts';
import { createChecker } from './services/checker.ts';
import { createItems } from './services/items.ts';

const config = loadConfig({
  DATA_DIR: mkdtempSync(path.join(tmpdir(), 'wishlist-')),
  APP_PASSWORD: 'correct horse',
  SESSION_SECRET: 'x'.repeat(32),
});
const db = openDb(':memory:');
// These tests never reach the internet.
const offline = async () => {
  throw new Error('offline');
};
const web = { scrape: offline, download: offline };
const checker = createChecker(createItems(db), offline);
let server: Server;
let base: string;

async function start(overrides = {}) {
  server = createApp({ ...config, ...overrides }, db, web, checker).listen(0);
  await new Promise((resolve) => server.once('listening', resolve));
  base = `http://127.0.0.1:${(server.address() as AddressInfo).port}/api`;
}

const login = (password: unknown, headers = {}) =>
  fetch(`${base}/login`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', ...headers },
    body: JSON.stringify({ password }),
  });

const cookieFrom = (res: Response) => res.headers.get('set-cookie')!.split(';')[0]!;

before(() => start());
beforeEach(async () => {
  server.close();
  await start(); // fresh rate limiter
});
after(() => server.close());

test('migrations create the schema', () => {
  const row = db.prepare("SELECT value FROM settings WHERE key = 'drop_threshold_percent'").get();
  assert.deepEqual(row, { value: '10' });
});

test('health is public, everything else needs a session', async () => {
  assert.equal((await fetch(`${base}/health`)).status, 200);
  assert.equal((await fetch(`${base}/session`)).status, 401);
  assert.equal((await fetch(`${base}/does-not-exist`)).status, 401);
});

test('login sets a working, locked-down cookie', async () => {
  const res = await login('correct horse');
  assert.equal(res.status, 204);
  const header = res.headers.get('set-cookie')!;
  for (const flag of ['HttpOnly', 'Secure', 'SameSite=Strict', 'Max-Age=2592000']) {
    assert.ok(header.includes(flag), flag);
  }
  const headers = { cookie: cookieFrom(res) };
  assert.equal((await fetch(`${base}/session`, { headers })).status, 204);
});

test('rejects forged and expired sessions', async () => {
  const valid = cookieFrom(await login('correct horse'));
  const [, signature] = valid.split('.');
  const forged = `wishlist_session=${Date.now() + 1e12}.${signature}`;
  assert.equal((await fetch(`${base}/session`, { headers: { cookie: forged } })).status, 401);

  const realNow = Date.now;
  Date.now = () => realNow() + 31 * 24 * 60 * 60 * 1000;
  try {
    assert.equal((await fetch(`${base}/session`, { headers: { cookie: valid } })).status, 401);
  } finally {
    Date.now = realNow;
  }
});

test('changing the password ends existing sessions', async () => {
  const headers = { cookie: cookieFrom(await login('correct horse')) };
  server.close();
  await start({ password: 'new password' });
  assert.equal((await fetch(`${base}/session`, { headers })).status, 401);
});

test('blocks an IP after 5 wrong passwords, but not other IPs', async () => {
  const from = (ip: string) => ({ 'X-Forwarded-For': ip });
  for (let i = 0; i < 5; i++) assert.equal((await login('nope', from('203.0.113.1'))).status, 401);
  assert.equal((await login('correct horse', from('203.0.113.1'))).status, 429);
  assert.equal((await login('correct horse', from('203.0.113.2'))).status, 204);
});

test('blocks writes from sibling subdomains', async () => {
  assert.equal((await login('correct horse', { 'Sec-Fetch-Site': 'same-site' })).status, 403);
});
