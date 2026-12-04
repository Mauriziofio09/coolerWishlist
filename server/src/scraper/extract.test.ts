import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { test } from 'node:test';
import { extractProduct } from './extract.ts';
import { readPage, RefusedError } from './index.ts';

const fixture = (name: string, url: string) =>
  extractProduct({
    html: fs.readFileSync(path.join(import.meta.dirname, 'fixtures', `${name}.html`), 'utf8'),
    url,
  });
const inline = (html: string) => extractProduct({ html, url: 'https://shop.example/p/1' });
const jsonLd = (data: unknown) =>
  `<script type="application/ld+json">${JSON.stringify(data)}</script>`;

// Saved from the live shops in December 2026.
test('Brack', () => {
  const product = fixture(
    'brack',
    'https://www.brack.ch/logitech-maus-mx-master-4-for-business-2015804',
  );
  assert.equal(product.title, 'Maus MX Master 4 for Business');
  assert.equal(product.price, 10020);
  assert.equal(product.currency, 'CHF');
  assert.equal(product.inStock, false);
  assert.match(product.imageUrl!, /^https:\/\/assets\.brack\.ch\/.*\.jpg$/);
});

test('Brack: each color has its own price', () => {
  const base = 'https://www.brack.ch/logitech-maus-mx-master-4-bluetooth-rf-wireless-';
  assert.equal(fixture('brack-variants', `${base}weiss-1969906`).price, 9155);
  const black = fixture('brack-variants', `${base}schwarz-1969905`);
  assert.equal(black.price, 12900);
  assert.match(black.title!, /Schwarz/);
});

test('Apple', () => {
  const url = 'https://www.apple.com/ch-de/shop/buy-airpods/airpods-pro-3';
  const product = fixture('apple', url);
  assert.equal(product.title, 'AirPods Pro 3');
  assert.equal(product.price, 21900);
  assert.equal(product.inStock, null);
});

test('Apple: a configured iPad', () => {
  const url = 'https://www.apple.com/ch-de/shop/buy-ipad/ipad-air/11-zoll-display-128gb-blau-wifi';
  const product = fixture('apple-configured', url);
  assert.equal(product.title, '11" iPad Air Wi‑Fi 128 GB - Blau');
  assert.equal(product.price, 72900);
});

test('Apple: without a configuration, the lowest price counts', () => {
  const url = 'https://www.apple.com/ch-de/shop/buy-ipad/ipad-air';
  const product = fixture('apple-variants', url);
  assert.equal(product.title, 'iPad Air');
  assert.equal(product.price, 99900); // lowest of the 5 variants kept in the fixture
});

test('Amazon', () => {
  const product = fixture('amazon', 'https://www.amazon.de/dp/B0FMYCCQKQ');
  assert.match(product.title!, /^Logitech MX Master 4/);
  assert.equal(product.price, 16698);
  assert.equal(product.currency, 'EUR');
  assert.equal(product.inStock, true);
  assert.match(product.imageUrl!, /SL1500/);
});

test("Amazon: without an offer, it doesn't take the price of another product", () => {
  assert.equal(fixture('amazon-no-offer', 'https://www.amazon.de/dp/B07W4DGFSM').price, null);
});

test('merges sources field by field', () => {
  const product = inline(`
    <title>Shop</title>
    <script type="application/ld+json">{ broken</script>
    ${jsonLd({ '@graph': [{ '@type': ['Product'], name: 'Tom &amp; Jerry' }] })}
    <meta property="og:title" content="ignored">
    <meta property="og:image" content="/a.jpg">
    <meta property="product:price:amount" content="1'299.95">
    <meta property="product:price:currency" content="CHF">`);
  assert.deepEqual(product, {
    title: 'Tom & Jerry',
    imageUrl: 'https://shop.example/a.jpg',
    price: 129995,
    currency: 'CHF',
    inStock: null,
  });
});

test('a price of 0 is a placeholder', () => {
  const offers = { price: '0.00', priceCurrency: 'CHF' };
  assert.equal(inline(jsonLd({ '@type': 'Product', name: 'x', offers })).price, null);
});

test('reads price ranges', () => {
  const offers = { '@type': 'AggregateOffer', lowPrice: 49.9, priceCurrency: 'CHF' };
  assert.equal(inline(jsonLd({ '@type': 'Product', name: 'x', offers })).price, 4990);
});

test('a redirect to a captcha counts as refused', () => {
  // What Digitec does.
  const page = { html: '<html></html>', url: 'https://www.digitec.ch/captcha' };
  assert.throws(() => readPage(page), RefusedError);
});
