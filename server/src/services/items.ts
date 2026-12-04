import type { Db } from '../db.ts';
import { canonicalUrl } from '../scraper/url.ts';

export interface ItemInput {
  url: string;
  title: string;
  shop: string;
  currency: string;
  price: number | null;
  note: string | null;
  imagePath: string | null;
  /** Only used when adding. Later, the price checks keep it up to date. */
  inStock: boolean | null;
}

export interface Item {
  id: number;
  url: string;
  title: string;
  shop: string;
  imagePath: string | null;
  currency: string;
  currentPrice: number | null;
  /** The price when the item was added, for the change tag. */
  firstPrice: number | null;
  note: string | null;
  status: 'ok' | 'out_of_stock' | 'check_failed';
  lastCheckedAt: string | null;
  createdAt: string;
}

const SELECT = `
  SELECT id, url, title, shop, image_path AS imagePath, currency, current_price AS currentPrice,
    (SELECT price FROM price_checks
     WHERE item_id = items.id AND price IS NOT NULL AND currency = items.currency
     ORDER BY checked_at, id LIMIT 1) AS firstPrice,
    note, status, last_checked_at AS lastCheckedAt, created_at AS createdAt
  FROM items`;

const CORRECTION_MS = 60 * 60 * 1000;

export function createItems(db: Db) {
  const get = (id: number) => db.prepare<[number], Item>(`${SELECT} WHERE id = ?`).get(id);

  const list = () => db.prepare<[], Item>(`${SELECT} ORDER BY created_at DESC, id DESC`).all();

  const findByUrl = (url: string) =>
    db
      .prepare<[string], { id: number }>('SELECT id FROM items WHERE canonical_url = ?')
      .get(canonicalUrl(url))?.id;

  function recordManualPrice(itemId: number, price: number, currency: string, now: string) {
    // Retyping a price shortly after entering it fixes a typo. It isn't a price change.
    const last = db
      .prepare<[number], { id: number; status: string; checked_at: string }>(
        `SELECT id, status, checked_at FROM price_checks
         WHERE item_id = ? ORDER BY checked_at DESC, id DESC LIMIT 1`,
      )
      .get(itemId);
    if (
      last?.status === 'manual' &&
      Date.parse(now) - Date.parse(last.checked_at) < CORRECTION_MS
    ) {
      db.prepare('UPDATE price_checks SET price = ?, currency = ? WHERE id = ?').run(
        price,
        currency,
        last.id,
      );
    } else {
      db.prepare(
        `INSERT INTO price_checks (item_id, price, currency, status, checked_at)
         VALUES (?, ?, ?, 'manual', ?)`,
      ).run(itemId, price, currency, now);
    }
  }

  /** `source` tells whether the price was typed or read from the page. */
  const create = db.transaction((input: ItemInput, source: 'manual' | 'page'): Item => {
    const now = new Date().toISOString();
    const status = input.inStock === false ? 'out_of_stock' : 'ok';
    const { lastInsertRowid } = db
      .prepare(
        `INSERT INTO items
           (url, canonical_url, title, shop, currency, current_price, note, image_path, status,
            last_checked_at, created_at, updated_at)
         VALUES (@url, @canonicalUrl, @title, @shop, @currency, @price, @note, @imagePath, @status,
            @checkedAt, @now, @now)`,
      )
      .run({
        ...input,
        inStock: null, // not a column
        canonicalUrl: canonicalUrl(input.url),
        status,
        checkedAt: source === 'page' ? now : null,
        now,
      });
    const id = Number(lastInsertRowid);
    if (source === 'page') {
      db.prepare(
        `INSERT INTO price_checks (item_id, price, currency, in_stock, status, checked_at)
         VALUES (?, ?, ?, ?, ?, ?)`,
      ).run(
        id,
        input.price,
        input.currency,
        input.inStock === null ? null : Number(input.inStock),
        status,
        now,
      );
    } else if (input.price !== null) {
      recordManualPrice(id, input.price, input.currency, now);
    }
    return get(id)!;
  });

  const update = db.transaction((before: Item, input: ItemInput): Item => {
    const now = new Date().toISOString();
    db.prepare(
      `UPDATE items SET url = @url, canonical_url = @canonicalUrl, title = @title, shop = @shop,
         currency = @currency, current_price = @price, note = @note, image_path = @imagePath, updated_at = @now
       WHERE id = @id`,
    ).run({ ...input, inStock: null, canonicalUrl: canonicalUrl(input.url), now, id: before.id });
    const changed = input.price !== before.currentPrice || input.currency !== before.currency;
    if (changed && input.price !== null) {
      recordManualPrice(before.id, input.price, input.currency, now);
    }
    return get(before.id)!;
  });

  const remove = (id: number) => db.prepare('DELETE FROM items WHERE id = ?').run(id).changes > 0;

  return { get, list, findByUrl, create, update, remove };
}
