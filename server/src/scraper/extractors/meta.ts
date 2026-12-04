import { load } from 'cheerio';
import { parsePrice } from '../price.ts';
import type { Product } from '../types.ts';

/** Reads Open Graph and similar meta tags. */
export function extractMeta(html: string): Partial<Product> {
  const $ = load(html);
  const meta = (...names: string[]) => {
    for (const name of names) {
      const value = $(`meta[property="${name}"], meta[name="${name}"], meta[itemprop="${name}"]`)
        .first()
        .attr('content')
        ?.trim();
      if (value) return value;
    }
    return null;
  };
  const price = meta('product:price:amount', 'og:price:amount', 'price');
  return {
    title: meta('og:title'),
    imageUrl: meta('og:image:secure_url', 'og:image'),
    price: price ? parsePrice(price) || null : null,
    currency: meta('product:price:currency', 'og:price:currency', 'priceCurrency'),
  };
}
