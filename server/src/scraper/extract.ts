import { load } from 'cheerio';
import { extractJsonLd } from './extractors/json-ld.ts';
import { extractMeta } from './extractors/meta.ts';
import { shops } from './shops/index.ts';
import type { Page, Product } from './types.ts';

export const findShop = (url: string) => shops.find((shop) => shop.matches(new URL(url)));

/** Merges all sources field by field. Earlier sources win. */
export function extractProduct({ html, url }: Page): Product {
  const sources = [
    extractJsonLd(html, url),
    extractMeta(html),
    findShop(url)?.parse(html, url) ?? {},
    { title: load(html)('title').first().text() },
  ];
  // Price and currency belong together, so they come from the same source.
  const priced = sources.find((source) => source.price);
  const title = sources.find((source) => source.title)?.title;
  const image = sources.find((source) => source.imageUrl)?.imageUrl;
  return {
    title: title?.replace(/­/g, '').replace(/\s+/g, ' ').trim() || null,
    imageUrl: (image && URL.parse(image, url)?.href) || null,
    price: priced?.price ?? null,
    currency: /^[A-Z]{3}$/.test(priced?.currency ?? '') ? priced!.currency! : null,
    inStock: sources.find((source) => typeof source.inStock === 'boolean')?.inStock ?? null,
  };
}
