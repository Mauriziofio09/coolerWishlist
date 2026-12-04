import assert from 'node:assert/strict';
import { mkdtempSync } from 'node:fs';
import type { AddressInfo } from 'node:net';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { after, beforeEach, test } from 'node:test';
import { createApp } from '../app.ts';
import { loadConfig } from '../config.ts';
import { openDb } from '../db.ts';
import { RefusedError, type Scrape } from '../scraper/index.ts';
import { createServices } from '../services/index.ts';

const db = openDb(':memory:');
const config = loadConfig({
  APP_PASSWORD: 'pw',
  SESSION_SECRET: 'x'.repeat(32),
  DATA_DIR: mkdtempSync(path.join(tmpdir(), 'wishlist-')),
});

const JPEG = Buffer.from('\xff\xd8\xff\xe0 not really a photo', 'latin1');
let scrape: Scrape;
const web = {
  scrape: (url: string) => scrape(url),
  download: async (url: string) => ({ body: JPEG, url }),
};
const services = createServices(config, db, web.scrape);
const server = createApp(config, db, web, services).listen(0);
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

const found = {
  title: 'Lamp',
  imageUrl: 'https://img.example/lamp.jpg',
  price: 12990,
  currency: 'CHF',
  inStock: true,
};

test('a link with complete details is added right away, with its own copy of the image', async () => {
  scrape = async (url) => ({ ...found, inStock: false, url });
  const { status, json } = await api('POST', '/items/from-link', { url: lamp.url });
  assert.equal(status, 201);
  assert.equal(json.item.currentPrice, 12990);
  assert.equal(json.item.status, 'out_of_stock');
  assert.deepEqual(checks(), [{ price: 12990, status: 'out_of_stock' }]);

  const image = `${base}/images/${json.item.imagePath}`;
  const res = await fetch(image, { headers: { cookie } });
  assert.equal(res.headers.get('content-type'), 'image/jpeg');
  assert.deepEqual(Buffer.from(await res.arrayBuffer()), JPEG);
  assert.equal((await fetch(image)).status, 401);
});

test('missing details come back as a draft for the form, and nothing is saved', async () => {
  scrape = async (url) => ({ ...found, price: null, imageUrl: null, url });
  const { status, json } = await api('POST', '/items/from-link', { url: lamp.url });
  assert.equal(status, 200);
  assert.equal(json.draft.title, 'Lamp');
  assert.deepEqual(Object.keys(json.fields), ['price', 'image']);
  assert.equal((await api('GET', '/items')).json.length, 0);
});

test('a shop that refuses still gives a draft, with the reason', async () => {
  scrape = async () => {
    throw new RefusedError('The shop refused the request (error 403).');
  };
  const { status, json } = await api('POST', '/items/from-link', { url: lamp.url });
  assert.equal(status, 200);
  assert.match(json.message, /refused.*bookmark button/);
  assert.equal(json.draft.url, 'https://www.galaxus.ch/lamp-1');
  assert.equal(json.draft.shop, 'Galaxus');
});

test('finds a duplicate behind a short link', async () => {
  await api('POST', '/items', lamp);
  scrape = async () => ({ ...found, url: lamp.url });
  const { status } = await api('POST', '/items/from-link', { url: 'https://digi.example/abc' });
  assert.equal(status, 409);
});

test('only accepts real images, and only its own file names', async () => {
  const upload = (body: Buffer) =>
    fetch(`${base}/images`, {
      method: 'POST',
      headers: { cookie, 'Content-Type': 'image/png' },
      body: new Uint8Array(body),
    });
  assert.equal((await upload(Buffer.from('<svg onload="alert(1)"/>'))).status, 400);
  const { imagePath } = (await (await upload(JPEG)).json()) as { imagePath: string };

  const good = await api('POST', '/items', { ...lamp, imagePath });
  assert.equal(good.json.imagePath, imagePath);
  const bad = await api('PUT', `/items/${good.json.id}`, { ...lamp, imagePath: '../wishlist.db' });
  assert.equal(bad.json.imagePath, null);
});

test('"Check now" updates the price and adds to the history', async () => {
  const { id } = (await api('POST', '/items', lamp)).json;
  scrape = async (url) => ({ ...found, url });
  const { json } = await api('POST', `/items/${id}/check`);
  assert.equal(json.currentPrice, 12990);
  assert.equal(json.firstPrice, 129995);
  const history = (await api('GET', `/items/${id}/checks`)).json;
  assert.deepEqual(
    history.map((c: { status: string }) => c.status),
    ['manual', 'ok'],
  );
  assert.equal((await api('POST', '/items/999/check')).status, 404);
});

test('a price drop shows up in the notifications until the item is opened', async () => {
  const { id } = (await api('POST', '/items', { ...lamp, targetPrice: '200' })).json;
  scrape = async (url) => ({ ...found, url });
  await api('POST', `/items/${id}/check`);
  const [first] = (await api('GET', '/notifications')).json;
  assert.deepEqual([first.itemId, first.type, first.readAt], [id, 'target', null]);
  assert.equal((await api('GET', `/items/${id}`)).json.dropped, 1);

  await api('POST', '/notifications/read', { itemId: id });
  assert.notEqual((await api('GET', '/notifications')).json[0].readAt, null);
});

test('settings', async () => {
  assert.equal((await api('PUT', '/settings', { dropThresholdPercent: 0 })).status, 400);
  assert.equal((await api('PUT', '/settings', { dropThresholdPercent: 25 })).status, 204);
  assert.deepEqual((await api('GET', '/settings')).json, {
    dropThresholdPercent: 25,
    pushPublicKey: null,
  });
});

test('the bookmark button fills in the form but saves nothing', async () => {
  const offer = (price: string) => ({
    url: `${lamp.url}#reviews`,
    html: `<script type="application/ld+json">${JSON.stringify({
      ...{ '@type': 'Product', name: 'Lamp', image: 'https://img.example/a.jpg' },
      offers: { price, priceCurrency: 'CHF' },
    })}</script>`,
  });
  const added = (await api('POST', '/items/from-page', offer('99.90'))).json;
  assert.equal(added.draft.currentPrice, 9990);
  assert.deepEqual(added.fields, {});
  assert.equal((await api('GET', '/items')).json.length, 0);

  const { id } = (await api('POST', '/items', lamp)).json;
  const known = (await api('POST', '/items/from-page', offer('99.90'))).json;
  assert.deepEqual([known.draft.id, known.draft.currentPrice], [id, 9990]);
  assert.match(known.message, /It was CHF 1'299\.95/);
  assert.equal((await api('GET', `/items/${id}`)).json.currentPrice, 129995);

  const unreadable = await api('POST', '/items/from-page', { url: lamp.url, html: '' });
  assert.equal(unreadable.json.draft.currentPrice, 129995);
  assert.ok(unreadable.json.fields.price);
  assert.equal((await api('POST', '/items/from-page', { url: 'javascript:1' })).status, 400);
});
