import assert from 'node:assert/strict';
import { beforeEach, test } from 'node:test';
import { WebPushError } from 'web-push';
import { openDb } from '../db.ts';
import { createAlerts } from './alerts.ts';
import { alertMessage } from './index.ts';
import { createItems, type ItemInput } from './items.ts';
import { createPush } from './push.ts';

const db = openDb(':memory:');
const alerts = createAlerts(db);
const items = createItems(db, alerts);
const input: ItemInput = {
  ...{ url: 'https://shop.example/a', title: 'Lamp', shop: 'Shop', currency: 'CHF', note: null },
  ...{ price: 100_00, targetPrice: null, imagePath: null, inStock: null },
};
const add = (changes: Partial<ItemInput> = {}) => items.create({ ...input, ...changes }, 'manual');

/** Runs one check per price (in francs) and returns the alerts. null = failed check. */
const check = (id: number, ...prices: (number | null)[]) =>
  prices.map((price) => {
    const status = price === null ? 'check_failed' : 'ok';
    const result = { status, price: price && price * 100, inStock: null, error: null } as const;
    return items.recordCheck(id, 'CHF', result)?.type ?? null;
  });

beforeEach(() => void db.exec('DELETE FROM items'));

test('target: alerts once, and again only after the price was above it', () => {
  const { id } = add({ targetPrice: 95_00 });
  assert.deepEqual(check(id, 98, 95, 95, 94, 96, 95), [null, 'target', null, null, null, 'target']);
});

test('drop: more than the threshold, compared to the previous successful check', () => {
  const { id } = add();
  // 100 → 90 is exactly 10%, which isn't more than 10%.
  assert.deepEqual(check(id, 90, null, 80, 80, 79), [null, null, 'drop', null, null]);
  alerts.setThreshold(50);
  assert.deepEqual(check(id, 45, 20), [null, 'drop']);
  alerts.setThreshold(10);
});

test('one alert if both apply, and a further big drop still counts', () => {
  const { id } = add({ targetPrice: 80_00 });
  assert.deepEqual(check(id, 70, 50), ['target', 'drop']);
});

test('a target that is already reached stays quiet until the price recovers', () => {
  const { id } = add({ targetPrice: 120_00 });
  assert.deepEqual(check(id, 100, 125, 119), [null, null, 'target']);
});

test('changing the target arms it again', () => {
  const item = add({ targetPrice: 95_00 });
  assert.deepEqual(check(item.id, 94), ['target']);
  items.update(items.get(item.id)!, { ...input, price: 94_00, targetPrice: 90_00 });
  assert.deepEqual(check(item.id, 90), ['target']);
});

test('an unrelated edit does not arm it again', () => {
  const item = add({ targetPrice: 95_00 });
  assert.deepEqual(check(item.id, 94), ['target']);
  items.update(items.get(item.id)!, { ...input, price: 94_00, targetPrice: 95_00, note: 'x' });
  assert.deepEqual(check(item.id, 94), [null]);
});

test('no alert while out of stock, but as soon as it is back', () => {
  const { id } = add({ targetPrice: 95_00 });
  const soldOut = { status: 'out_of_stock', price: 50_00, inStock: false, error: null } as const;
  assert.equal(items.recordCheck(id, 'CHF', soldOut), null);
  assert.deepEqual(check(id, 50), ['target']);
});

test('the badge shows while the alert is unread and the price is still low', () => {
  const { id } = add();
  check(id, 70);
  assert.equal(items.get(id)!.dropped, 1);
  check(id, 75);
  assert.equal(items.get(id)!.dropped, 0);
  check(id, 70);
  alerts.markRead(id);
  assert.equal(items.get(id)!.dropped, 0);
});

test('the message has Swiss prices and opens the item', () => {
  const item = add({ price: 1500_00 });
  const alert = items.recordCheck(item.id, 'CHF', {
    ...{ status: 'ok', price: 1299_95, inStock: true, error: null },
  });
  assert.deepEqual(alertMessage(alert!, item), {
    title: 'Lamp',
    body: "Price dropped: CHF 1'299.95 instead of CHF 1'500.00",
    url: `/items/${item.id}`,
  });
});

test('push: expired devices are removed, others are kept', async () => {
  const warn = console.warn;
  console.warn = () => {};
  const vapid = { subject: 'https://example.com', publicKey: 'a', privateKey: 'b' };
  const push = createPush(db, vapid, async ({ endpoint }) => {
    const statusCode = Number(endpoint.split('/').at(-1));
    if (statusCode !== 201) throw new WebPushError('x', statusCode, {}, '', endpoint);
    return { statusCode, body: '', headers: {} };
  });
  for (const status of [201, 410, 404, 500]) {
    push.subscribe({
      endpoint: `https://push.example/${status}`,
      keys: { p256dh: 'a', auth: 'b' },
    });
  }
  assert.equal(await push.sendToAll({ title: '', body: '', url: '/' }), 1);
  console.warn = warn;
  assert.deepEqual(db.prepare('SELECT endpoint FROM push_subscriptions').pluck().all(), [
    'https://push.example/201',
    'https://push.example/500',
  ]);
});
