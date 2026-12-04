import { Router, type Request, type Response } from 'express';
import type { Db } from '../db.ts';
import { parsePrice } from '../scraper/price.ts';
import { cleanUrl, shopName } from '../scraper/url.ts';
import { createItems, type ItemInput } from '../services/items.ts';

type FieldErrors = Partial<Record<'url' | 'title' | 'price' | 'currency', string>>;

/** Checks the edit form. All fields arrive as the text that was typed. */
function readForm(body: Record<string, unknown> = {}): ItemInput | { fields: FieldErrors } {
  const text = (name: string) => {
    const value = body[name];
    return typeof value === 'string' ? value.trim() : '';
  };
  const fields: FieldErrors = {};

  const url = cleanUrl(text('url'));
  if (!url) fields.url = 'Enter a full link, starting with https://';
  const title = text('title');
  if (!title) fields.title = 'Enter a title.';
  const price = text('price') ? parsePrice(text('price')) : null;
  if (text('price') && price === null) fields.price = "Enter a price like 1'299.95.";
  const currency = text('currency') || 'CHF';
  if (!/^[A-Z]{3}$/.test(currency)) fields.currency = 'Choose a currency.';

  if (!url || Object.keys(fields).length) return { fields };
  const shop = text('shop') || shopName(url);
  return { url, title, shop, currency, price, note: text('note') || null };
}

export function itemRoutes(db: Db) {
  const items = createItems(db);
  const router = Router();

  /** Reads the form and answers the request itself if something is wrong with it. */
  function validInput(req: Request, res: Response, ownId?: number): ItemInput | undefined {
    const input = readForm(req.body);
    if ('fields' in input) {
      res.status(400).json({ message: 'Please check the marked fields.', fields: input.fields });
      return;
    }
    const existing = items.findByUrl(input.url);
    if (existing !== undefined && existing !== ownId) {
      res.status(409).json({ message: 'This is already on your list.', itemId: existing });
      return;
    }
    return input;
  }

  const notFound = (res: Response) =>
    res.status(404).json({ message: "This item isn't on your list anymore." });

  router.get('/', (_req, res) => {
    res.json(items.list());
  });

  router.post('/', (req, res) => {
    const input = validInput(req, res);
    if (input) res.status(201).json(items.create(input));
  });

  router.get('/:id', (req, res) => {
    const item = items.get(Number(req.params.id));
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
