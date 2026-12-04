import assert from 'node:assert/strict';
import { test } from 'node:test';
import { parsePrice } from './price.ts';

const cases: [string, number | null][] = [
  ["1'299.95", 129995],
  ['1’299.–', 129900],
  ['CHF 49.90', 4990],
  ['49,90 €', 4990],
  ['ab 199.–', 19900],
  ['Fr.49.90', 4990],
  ['CHF 1’299.95', 129995],
  ['1.299,95 €', 129995],
  ['1,299.95', 129995],
  ['1 299.95', 129995],
  ["1'234'567.5", 123456750],
  ['1299.-', 129900],
  ['1299', 129900],
  ['0.05', 5],
  ['199.– statt 299.–', 19900],
  ['Preis: 12.50.', 1250],
  ['12.345,6789', null],
  ['1299.999', null],
  ['sold out', null],
  ['', null],
];

for (const [text, expected] of cases) {
  test(`parsePrice(${JSON.stringify(text)})`, () => assert.equal(parsePrice(text), expected));
}
