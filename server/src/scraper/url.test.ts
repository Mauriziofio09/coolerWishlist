import assert from 'node:assert/strict';
import { test } from 'node:test';
import { canonicalUrl, cleanUrl, shopName } from './url.ts';

test('strips tracking but keeps parameters that pick a variant', () => {
  assert.equal(
    cleanUrl(' https://www.brack.ch/thing-1?utm_source=x&color=red&ref=abc&tag=t#reviews '),
    'https://www.brack.ch/thing-1?color=red',
  );
});

test('shortens Amazon links to the product ID', () => {
  const short = 'https://www.amazon.de/dp/B0ABCDEF12';
  assert.equal(cleanUrl('https://www.amazon.de/Nice-Thing/dp/B0ABCDEF12/ref=sr_1_1?th=1'), short);
  assert.equal(cleanUrl('https://www.amazon.de/gp/product/B0ABCDEF12'), short);
});

test('rejects anything that is not a plain http(s) link', () => {
  for (const text of [
    '',
    'hello',
    'javascript:alert(1)',
    'file:///etc/passwd',
    'https://a:b@c.ch',
  ]) {
    assert.equal(cleanUrl(text), null, text);
  }
});

test('different spellings count as the same product', () => {
  assert.equal(
    canonicalUrl('https://www.brack.ch/thing-1/?b=2&a=1'),
    canonicalUrl('http://brack.ch/thing-1?a=1&b=2'),
  );
});

test('Galaxus links match in all languages', () => {
  assert.equal(
    canonicalUrl('https://www.galaxus.ch/de/s1/product/logitech-maus-123'),
    canonicalUrl('https://www.galaxus.ch/en/s1/product/logitech-mouse-123'),
  );
});

test('shop name comes from the domain', () => {
  assert.equal(shopName('https://www.galaxus.ch/x'), 'Galaxus');
  assert.equal(shopName('https://en.zalando.ch/x'), 'Zalando');
});
