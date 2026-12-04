import assert from 'node:assert/strict';
import type { AddressInfo } from 'node:net';
import { after, beforeEach, test } from 'node:test';
import { createApp } from '../app.ts';
import { loadConfig } from '../config.ts';
import { openDb } from '../db.ts';

const db = openDb(':memory:');
const config = loadConfig({ APP_PASSWORD: 'pw', SESSION_SECRET: 'x'.repeat(32) });
const server = createApp(config, db).listen(0);
await new Promise((resolve) => server.once('listening', resolve));
const base = `http://127.0.0.1:${(server.address() as AddressInfo).port}/api`;
let cookie = '';

async function api(method: string, path: string, body?: object) {
  const res = await fetch(base + path, {
    method,
    headers: { 'Content-Type': 'application/json', cookie },
    body: body && JSON.stringify(body),
  });
  const text = await res.text();
  const json = res.headers.get('content-type')?.includes('json') ? JSON.parse(text) : null;
  return { status: res.status, json, headers: res.headers };
}

cookie = (await api('POST', '/login', { password: 'pw' })).headers
  .get('set-cookie')!
  .split(';')[0]!;
beforeEach(() => void db.exec('DELETE FROM items'));
after(() => server.close());

const lamp = {
  url: 'https://www.galaxus.ch/lamp-1?utm_source=mail',
  title: ' Lamp ',
  price: "1'299.95",
  currency: 'CHF',
};
const checks = () => db.prepare('SELECT price, status FROM price_checks ORDER BY id').all();

test('create, read, update and delete', async () => {
  const created = await api('POST', '/items', lamp);
  assert.equal(created.status, 201);
  const { id, ...item } = created.json;
  assert.equal(item.url, 'https://www.galaxus.ch/lamp-1');
  assert.equal(item.title, 'Lamp');
  assert.equal(item.shop, 'Galaxus');
  assert.equal(item.currentPrice, 129995);

  const updated = await api('PUT', `/items/${id}`, { ...lamp, title: 'Desk lamp', note: 'Black' });
  assert.equal(updated.json.title, 'Desk lamp');
  assert.equal((await api('GET', `/items/${id}`)).json.note, 'Black');
  assert.equal((await api('GET', '/items')).json.length, 1);

  assert.equal((await api('DELETE', `/items/${id}`)).status, 204);
  assert.equal((await api('GET', `/items/${id}`)).status, 404);
  assert.deepEqual(checks(), []);
});

test('reports every wrong field at once', async () => {
  const { status, json } = await api('POST', '/items', { url: 'nope', price: 'cheap' });
  assert.equal(status, 400);
  assert.deepEqual(Object.keys(json.fields).sort(), ['price', 'title', 'url']);
  assert.equal((await api('POST', '/items')).status, 400);
});

test('finds duplicates, also when editing', async () => {
  const first = (await api('POST', '/items', lamp)).json;
  const again = await api('POST', '/items', { ...lamp, url: 'https://galaxus.ch/lamp-1/' });
  assert.equal(again.status, 409);
  assert.equal(again.json.itemId, first.id);

  const other = (await api('POST', '/items', { ...lamp, url: 'https://brack.ch/2' })).json;
  assert.equal((await api('PUT', `/items/${other.id}`, lamp)).status, 409);
});

test('a quick price correction replaces the entry, a later change adds one', async () => {
  const { id } = (await api('POST', '/items', { ...lamp, price: '100' })).json;
  const corrected = await api('PUT', `/items/${id}`, { ...lamp, price: '200' });
  assert.equal(corrected.json.firstPrice, 20000);

  db.exec("UPDATE price_checks SET checked_at = '2026-01-01T00:00:00.000Z'");
  const changed = await api('PUT', `/items/${id}`, { ...lamp, price: '150' });
  assert.equal(changed.json.firstPrice, 20000);
  assert.equal(changed.json.currentPrice, 15000);
  assert.deepEqual(checks(), [
    { price: 20000, status: 'manual' },
    { price: 15000, status: 'manual' },
  ]);
});

test('a price in another currency is not compared', async () => {
  const { id } = (await api('POST', '/items', lamp)).json;
  db.exec("UPDATE price_checks SET checked_at = '2026-01-01T00:00:00.000Z'");
  const { json } = await api('PUT', `/items/${id}`, { ...lamp, price: '90', currency: 'EUR' });
  assert.equal(json.firstPrice, 9000);
});
