import type { Config } from '../config.ts';
import type { Db } from '../db.ts';
import type { Services } from '../app.ts';
import type { Scrape } from '../scraper/index.ts';
import { createAlerts, type Alert } from './alerts.ts';
import { createChecker } from './checker.ts';
import { createItems, type Item } from './items.ts';
import { createPush, type Push } from './push.ts';

const number = new Intl.NumberFormat('de-CH', { minimumFractionDigits: 2 });
const formatPrice = (cents: number, currency: string) =>
  `${currency} ${number.format(cents / 100).replaceAll('’', "'")}`;

export const alertMessage = ({ type, oldPrice, newPrice, currency }: Alert, item: Item) => ({
  title: item.title,
  body: [
    type === 'target' ? 'Target price reached' : 'Price dropped',
    formatPrice(newPrice, currency) +
      (oldPrice !== null && oldPrice > newPrice
        ? ` instead of ${formatPrice(oldPrice, currency)}`
        : ''),
  ].join(': '),
  url: `/items/${item.id}`,
});

export function createServices(
  config: Config,
  db: Db,
  scrape: Scrape,
  push: Push = createPush(db, config.vapid),
  pause?: () => Promise<void>,
): Services {
  const alerts = createAlerts(db);
  const items = createItems(db, alerts);
  const onAlert = (alert: Alert, item: Item) =>
    push.sendToAll(alertMessage(alert, item)).catch(console.error);
  return { items, alerts, push, checker: createChecker(items, scrape, onAlert, pause) };
}
