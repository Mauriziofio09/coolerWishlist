import type { Db } from '../db.ts';
import { canonicalUrl } from '../scraper/url.ts';
import { decideAlert, type Alert, type Alerts } from './alerts.ts';

export interface ItemInput {
  url: string;
  title: string;
  shop: string;
  currency: string;
  price: number | null;
  targetPrice: number | null;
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
  targetPrice: number | null;
  /** 1 = there's an unread alert, and the price is still that low. */
  dropped: 0 | 1;
  note: string | null;
  status: 'ok' | 'out_of_stock' | 'check_failed';
  lastCheckedAt: string | null;
  createdAt: string;
}

export interface CheckResult {
  status: 'ok' | 'out_of_stock' | 'check_failed';
  price: number | null;
  inStock: boolean | null;
  error: string | null;
}

/** One entry of the price history. Failed checks have no price. */
export interface PriceCheck {
  price: number | null;
  currency: string | null;
  status: CheckResult['status'] | 'manual';
  error: string | null;
  checkedAt: string;
}

const SELECT = `
  SELECT id, url, title, shop, image_path AS imagePath, currency, current_price AS currentPrice,
    (SELECT price FROM price_checks
     WHERE item_id = items.id AND price IS NOT NULL AND currency = items.currency
     ORDER BY checked_at, id LIMIT 1) AS firstPrice,
    target_price AS targetPrice,
    EXISTS (SELECT 1 FROM notifications
     WHERE item_id = items.id AND read_at IS NULL AND current_price <= new_price) AS dropped,
    note, status, last_checked_at AS lastCheckedAt, created_at AS createdAt
  FROM items`;

const CORRECTION_MS = 60 * 60 * 1000;

/** Setting a target that's already reached doesn't alert. The price has to fall to it. */
const isArmed = ({ price, targetPrice }: ItemInput) =>
  Number(price === null || targetPrice === null || price > targetPrice);

export function createItems(db: Db, alerts: Alerts) {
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

  /** Stores the result of a check. Returns an alert if the price dropped enough. */
  const recordCheck = db.transaction(
    (id: number, currency: string, result: CheckResult): Alert | null => {
      const { status, price, inStock, error } = result;
      const now = new Date().toISOString();
      const item = db
        .prepare<[number], { target: number | null; armed: number }>(
          'SELECT target_price AS target, target_armed AS armed FROM items WHERE id = ?',
        )
        .get(id)!;
      const previous =
        db
          .prepare<[number, string], number>(
            `SELECT price FROM price_checks
             WHERE item_id = ? AND currency = ? AND price IS NOT NULL AND status IN ('ok', 'manual')
             ORDER BY checked_at DESC, id DESC LIMIT 1`,
          )
          .pluck()
          .get(id, currency) ?? null;

      db.prepare(
        `INSERT INTO price_checks (item_id, price, currency, in_stock, status, error, checked_at)
         VALUES (?, ?, ?, ?, ?, ?, ?)`,
      ).run(id, price, currency, inStock === null ? null : Number(inStock), status, error, now);
      // Without a new price, the last known one stays.
      db.prepare(
        `UPDATE items SET status = ?, last_checked_at = ?, current_price = coalesce(?, current_price)
         WHERE id = ?`,
      ).run(status, now, price, id);

      // A low price doesn't help while the item can't be bought.
      if (price === null || status !== 'ok') return null;
      const { target, armed } = item;
      const thresholdPercent = alerts.threshold();
      const type = decideAlert({ price, previous, target, armed: !!armed, thresholdPercent });
      if (target !== null) {
        db.prepare('UPDATE items SET target_armed = ? WHERE id = ?').run(
          Number(price > target),
          id,
        );
      }
      if (!type) return null;
      const alert = { itemId: id, type, oldPrice: previous, newPrice: price, currency };
      alerts.add(alert);
      return alert;
    },
  );

  const checks = (id: number) =>
    db
      .prepare<[number], PriceCheck>(
        `SELECT price, currency, status, error, checked_at AS checkedAt FROM price_checks
         WHERE item_id = ? ORDER BY checked_at, id`,
      )
      .all(id);

  /** `source` tells whether the price was typed or read from the page. */
  const create = db.transaction((input: ItemInput, source: 'manual' | 'page'): Item => {
    const now = new Date().toISOString();
    const status = input.inStock === false ? 'out_of_stock' : 'ok';
    const { lastInsertRowid } = db
      .prepare(
        `INSERT INTO items
           (url, canonical_url, title, shop, currency, current_price, target_price, target_armed, note, image_path, status,
            created_at, updated_at)
         VALUES (@url, @canonicalUrl, @title, @shop, @currency, @price, @targetPrice, @armed, @note, @imagePath, @status,
            @now, @now)`,
      )
      .run({
        ...input,
        inStock: null, // not a column
        armed: isArmed(input),
        canonicalUrl: canonicalUrl(input.url),
        status,
        now,
      });
    const id = Number(lastInsertRowid);
    if (source === 'page') {
      recordCheck(id, input.currency, { ...input, status, error: null });
    } else if (input.price !== null) {
      recordManualPrice(id, input.price, input.currency, now);
    }
    return get(id)!;
  });

  const update = db.transaction((before: Item, input: ItemInput): Item => {
    const now = new Date().toISOString();
    const priceChanged = input.price !== before.currentPrice || input.currency !== before.currency;
    const changed = priceChanged || input.targetPrice !== before.targetPrice;
    db.prepare(
      `UPDATE items SET url = @url, canonical_url = @canonicalUrl, title = @title, shop = @shop,
         currency = @currency, current_price = @price, note = @note, target_price = @targetPrice,
         target_armed = CASE WHEN @changed THEN @armed ELSE target_armed END,
         image_path = @imagePath, updated_at = @now
       WHERE id = @id`,
    ).run({
      ...input,
      inStock: null,
      canonicalUrl: canonicalUrl(input.url),
      changed: Number(changed),
      armed: isArmed(input),
      now,
      id: before.id,
    });
    if (priceChanged && input.price !== null) {
      recordManualPrice(before.id, input.price, input.currency, now);
    }
    return get(before.id)!;
  });

  const remove = (id: number) => db.prepare('DELETE FROM items WHERE id = ?').run(id).changes > 0;

  return { get, list, findByUrl, create, update, remove, recordCheck, checks };
}

export type Items = ReturnType<typeof createItems>;
