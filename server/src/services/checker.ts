import { ScrapeError, type Product, type Scrape } from '../scraper/index.ts';
import type { Alert } from './alerts.ts';
import type { CheckResult, Item, Items } from './items.ts';

const randomDelay = () =>
  new Promise<void>((resolve) => setTimeout(resolve, 5_000 + Math.random() * 25_000));

const failed = (error: string): CheckResult => ({
  status: 'check_failed',
  price: null,
  inStock: null,
  error,
});

function judge(item: Item, { price, currency, inStock }: Product): CheckResult {
  if (price !== null && currency && currency !== item.currency) {
    return failed(`The shop shows the price in ${currency}, but this item uses ${item.currency}.`);
  }
  if (inStock === false) return { status: 'out_of_stock', price, inStock, error: null };
  if (price === null) return failed('No price found on the page.');
  return { status: 'ok', price, inStock, error: null };
}

export function createChecker(
  items: Items,
  scrape: Scrape,
  onAlert: (alert: Alert, item: Item) => unknown,
  pause = randomDelay,
) {
  let queue: Promise<unknown> = Promise.resolve();
  let progress = { done: 0, total: 0 };

  async function check(id: number): Promise<Item | undefined> {
    const item = items.get(id);
    if (!item) return;
    const result = await scrape(item.url).then(
      (product) => judge(item, product),
      (error) => {
        if (error instanceof ScrapeError) return failed(error.message);
        console.error(`Checking item ${id} failed:`, error);
        return failed('Something went wrong.');
      },
    );
    // It may have been deleted or given another link in the meantime.
    if (items.get(id)?.url === item.url) {
      const alert = items.recordCheck(id, item.currency, result);
      if (alert) onAlert(alert, item);
    }
    return items.get(id);
  }

  /** Waits for its turn, so there's only ever one request at a time. */
  function checkOne(id: number) {
    const result = queue.then(() => check(id));
    queue = result.catch(() => {});
    return result;
  }

  /** Does nothing if a run is already going. */
  async function checkAll() {
    if (progress.total) return;
    const ids = items.list().map((item) => item.id);
    progress = { done: 0, total: ids.length };
    try {
      for (const id of ids) {
        if (progress.done) await pause();
        await checkOne(id).catch((error) => console.error(`Checking item ${id} failed:`, error));
        progress.done++;
      }
    } finally {
      progress = { done: 0, total: 0 };
    }
  }

  return { checkOne, checkAll, progress: () => progress };
}

export type Checker = ReturnType<typeof createChecker>;
