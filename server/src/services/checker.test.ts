import assert from 'node:assert/strict';
import { beforeEach, test } from 'node:test';
import { openDb } from '../db.ts';
import { ScrapeError, type ScrapeResult } from '../scraper/index.ts';
import { createAlerts } from './alerts.ts';
import { createChecker } from './checker.ts';
import { createItems } from './items.ts';

const db = openDb(':memory:');
const items = createItems(db, createAlerts(db));
const noAlert = () => {};
const page = { title: 'x', imageUrl: null, price: 9000, currency: 'CHF', inStock: true };

const add = (name: string) =>
  items.create(
    {
      ...{ url: `https://shop.example/${name}`, title: name, shop: 'Shop', currency: 'CHF' },
      ...{ price: 10000, targetPrice: null, note: null, imagePath: null, inStock: null },
    },
    'manual',
  ).id;

/** Answers each link with a product, or throws the given error. */
const answers =
  (pages: Record<string, Partial<ScrapeResult> | Error>) =>
  async (url: string): Promise<ScrapeResult> => {
    const answer = pages[new URL(url).pathname.slice(1)]!;
    if (answer instanceof Error) throw answer;
    return { ...page, url, ...answer };
  };
const noPause = async () => {};

beforeEach(() => void db.exec('DELETE FROM items'));

test('one broken item never stops the others, and every result is stored', async () => {
  const ids = ['crash', 'refused', 'noprice', 'soldout', 'euro', 'good'].map(add);
  const errors = console.error;
  console.error = () => {};
  await createChecker(
    items,
    answers({
      crash: new TypeError('bug'),
      refused: new ScrapeError('Refused.'),
      noprice: { price: null },
      soldout: { price: null, inStock: false },
      euro: { currency: 'EUR' },
      good: {},
    }),
    noAlert,
    noPause,
  ).checkAll();
  console.error = errors;

  const results = ids.map((id) => {
    const { status, currentPrice } = items.get(id)!;
    return [status, currentPrice, items.checks(id).at(-1)!.error];
  });
  assert.deepEqual(results, [
    ['check_failed', 10000, 'Something went wrong.'],
    ['check_failed', 10000, 'Refused.'],
    ['check_failed', 10000, 'No price found on the page.'],
    ['out_of_stock', 10000, null],
    ['check_failed', 10000, 'The shop shows the price in EUR, but this item uses CHF.'],
    ['ok', 9000, null],
  ]);
});

test('one request at a time, with pauses, and runs never overlap', async () => {
  const [first] = ['a', 'b', 'c'].map(add);
  let active = 0;
  let requests = 0;
  let pauses = 0;
  const checker = createChecker(
    items,
    async (url) => {
      assert.equal(++active, 1);
      requests++;
      await new Promise((resolve) => setTimeout(resolve, 5));
      active--;
      return { ...page, url };
    },
    noAlert,
    async () => void pauses++,
  );
  const run = checker.checkAll();
  assert.equal(checker.progress().total, 3);
  await Promise.all([run, checker.checkAll(), checker.checkOne(first!)]);
  assert.equal(requests, 4); // 3 from one run, 1 from "Check now"
  assert.equal(pauses, 2);
  assert.equal(checker.progress().total, 0);
});

test('drops the result if the item was deleted during the check', async () => {
  const id = add('gone');
  const checker = createChecker(
    items,
    async (url) => {
      items.remove(id);
      return { ...page, url };
    },
    noAlert,
  );
  assert.equal(await checker.checkOne(id), undefined);
});
