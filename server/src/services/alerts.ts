import type { Db } from '../db.ts';

export interface Alert {
  itemId: number;
  type: 'target' | 'drop';
  oldPrice: number | null;
  newPrice: number;
  currency: string;
}

interface PriceChange {
  price: number;
  /** From the previous successful check, in the same currency. */
  previous: number | null;
  target: number | null;
  /** Off after a target alert, until the price has been above the target again. */
  armed: boolean;
  thresholdPercent: number;
}

/** One alert at most: reaching the target matters more than the size of the drop. */
export function decideAlert(change: PriceChange): Alert['type'] | null {
  const { price, previous, target, armed, thresholdPercent } = change;
  if (target !== null && armed && price <= target) return 'target';
  if (previous !== null && (previous - price) * 100 > previous * thresholdPercent) return 'drop';
  return null;
}

/** The notification list and the settings for it. */
export function createAlerts(db: Db) {
  const threshold = () =>
    Number(
      db.prepare("SELECT value FROM settings WHERE key = 'drop_threshold_percent'").pluck().get(),
    );

  const setThreshold = (percent: number) =>
    db
      .prepare("UPDATE settings SET value = ? WHERE key = 'drop_threshold_percent'")
      .run(String(percent));

  const add = (alert: Alert) =>
    db
      .prepare(
        `INSERT INTO notifications (item_id, type, old_price, new_price, currency, created_at)
         VALUES (@itemId, @type, @oldPrice, @newPrice, @currency, @now)`,
      )
      .run({ ...alert, now: new Date().toISOString() });

  const list = () =>
    db
      .prepare(
        `SELECT n.id, n.item_id AS itemId, i.title, i.image_path AS imagePath, n.type,
           n.old_price AS oldPrice, n.new_price AS newPrice, n.currency, n.read_at AS readAt,
           n.created_at AS createdAt
         FROM notifications n JOIN items i ON i.id = n.item_id
         ORDER BY n.created_at DESC, n.id DESC LIMIT 100`,
      )
      .all();

  /** Marks the alerts of one item as read, or all of them. */
  const markRead = (itemId: number | null) =>
    db
      .prepare(
        `UPDATE notifications SET read_at = @now
         WHERE read_at IS NULL AND (@itemId IS NULL OR item_id = @itemId)`,
      )
      .run({ itemId, now: new Date().toISOString() });

  return { threshold, setThreshold, add, list, markRead };
}

export type Alerts = ReturnType<typeof createAlerts>;
