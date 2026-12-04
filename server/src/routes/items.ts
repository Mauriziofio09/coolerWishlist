import { Router, type Request, type Response } from 'express';
import { parsePrice } from '../scraper/price.ts';
import { cleanUrl, shopName } from '../scraper/url.ts';
import { ScrapeError, type Scrape, type ScrapeResult } from '../scraper/index.ts';
import type { Images } from '../services/images.ts';
import type { Checker } from '../services/checker.ts';
import type { ItemInput, Items } from '../services/items.ts';

type FieldErrors = Partial<Record<'url' | 'title' | 'price' | 'targetPrice' | 'currency', string>>;

/** Checks the edit form. All fields arrive as the text that was typed. */
function readForm(
  images: Images,
  body: Record<string, unknown> = {},
): ItemInput | { fields: FieldErrors } {
  const text = (name: string) => {
    const value = body[name];
    return typeof value === 'string' ? value.trim() : '';
  };
  const fields: FieldErrors = {};

  const url = cleanUrl(text('url'));
  if (!url) fields.url = 'Enter a full link, starting with https://';
  const title = text('title');
  if (!title) fields.title = 'Enter a title.';
  const price = (name: 'price' | 'targetPrice') => {
    const value = text(name) ? parsePrice(text(name)) : null;
    if (text(name) && value === null) fields[name] = "Enter a price like 1'299.95.";
    return value;
  };
  const prices = { price: price('price'), targetPrice: price('targetPrice') };
  const currency = text('currency') || 'CHF';
  if (!/^[A-Z]{3}$/.test(currency)) fields.currency = 'Choose a currency.';

  if (!url || Object.keys(fields).length) return { fields };
  const shop = text('shop') || shopName(url);
  return {
    url,
    title,
    shop,
    currency,
    ...prices,
    note: text('note') || null,
    imagePath: images.exists(text('imagePath')) ? text('imagePath') : null,
    inStock: text('inStock') === 'false' ? false : null,
  };
}

export function itemRoutes(items: Items, images: Images, scrape: Scrape, checker: Checker) {
  const router = Router();

  function isDuplicate(url: string, res: Response, ownId?: number): boolean {
    const existing = items.findByUrl(url);
    if (existing === undefined || existing === ownId) return false;
    res.status(409).json({ message: 'This is already on your list.', itemId: existing });
    return true;
  }

  /** Reads the form and answers the request itself if something is wrong with it. */
  function validInput(req: Request, res: Response, ownId?: number): ItemInput | undefined {
    const input = readForm(images, req.body);
    if ('fields' in input) {
      res.status(400).json({ message: 'Please check the marked fields.', fields: input.fields });
      return;
    }
    return isDuplicate(input.url, res, ownId) ? undefined : input;
  }

  const notFound = (res: Response) =>
    res.status(404).json({ message: "This item isn't on your list anymore." });

  router.get('/', (_req, res) => {
    res.json(items.list());
  });

  router.post('/', (req, res) => {
    const input = validInput(req, res);
    if (input) res.status(201).json(items.create(input, 'manual'));
  });

  /** Adds the item if everything was found. Otherwise returns a draft for the form. */
  router.post('/from-link', async (req, res) => {
    const url = cleanUrl(String(req.body?.url ?? ''));
    if (!url) {
      res.status(400).json({ message: 'Paste a full link, starting with https://' });
      return;
    }
    if (isDuplicate(url, res)) return;

    let found: ScrapeResult | null = null;
    let message = 'Not everything was found. Please fill in the marked fields.';
    try {
      found = await scrape(url);
    } catch (error) {
      if (!(error instanceof ScrapeError)) throw error;
      message = `${error.message} Please fill in the details yourself.`;
    }

    // Short links only show their real address after the redirect.
    const finalUrl = (found && cleanUrl(found.url)) || url;
    if (isDuplicate(finalUrl, res)) return;
    const input = {
      url: finalUrl,
      title: found?.title ?? '',
      shop: shopName(finalUrl),
      currency: found?.currency ?? 'CHF',
      price: found?.price ?? null,
      targetPrice: null,
      note: null,
      imagePath: found?.imageUrl ? await images.saveFromUrl(found.imageUrl) : null,
      inStock: found?.inStock ?? null,
    };
    if (isDuplicate(finalUrl, res)) return; // added in another tab in the meantime

    const missing = {
      ...(!input.title && { title: 'Not found.' }),
      ...(input.price === null && { price: 'Not found.' }),
      ...(input.price !== null && !found?.currency && { currency: 'Check the currency.' }),
      ...(!input.imagePath && { image: 'Not found.' }),
    };
    if (Object.keys(missing).length === 0) {
      res.status(201).json({ item: items.create(input, 'page') });
      return;
    }
    const { price: currentPrice, ...draft } = input;
    res.json({ draft: { ...draft, currentPrice }, fields: missing, message });
  });

  router.get('/:id', (req, res) => {
    const item = items.get(Number(req.params.id));
    if (item) res.json(item);
    else notFound(res);
  });

  router.get('/:id/checks', (req, res) => {
    res.json(items.checks(Number(req.params.id)));
  });

  router.post('/:id/check', async (req, res) => {
    const item = await checker.checkOne(Number(req.params.id));
    if (item) res.json(item);
    else notFound(res);
  });

  router.put('/:id', (req, res) => {
    const item = items.get(Number(req.params.id));
    if (!item) return void notFound(res);
    const input = validInput(req, res, item.id);
    if (input) res.json(items.update(item, input));
  });

  router.delete('/:id', (req, res) => {
    if (items.remove(Number(req.params.id))) res.sendStatus(204);
    else notFound(res);
  });

  return router;
}
