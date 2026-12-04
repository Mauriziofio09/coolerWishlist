import { load } from 'cheerio';
import { parsePrice } from '../price.ts';
import type { Product } from '../types.ts';
import { canonicalUrl } from '../url.ts';

type Json = Record<string, unknown>;

const list = (value: unknown): Json[] =>
  [value].flat().filter((entry): entry is Json => !!entry && typeof entry === 'object');

const text = (value: unknown) =>
  typeof value === 'string' ? load(value, null, false).text().trim() || null : null;

const hasType = (entry: Json, type: string) => [entry['@type']].flat().includes(type);

/** Machine-readable prices use a dot for decimals. Some shops still put formatted text there. */
function readPrice(value: unknown): number | null {
  if (typeof value !== 'string' && typeof value !== 'number') return null;
  const amount = Number(value);
  const price = Number.isNaN(amount) ? parsePrice(String(value)) : Math.round(amount * 100);
  return price && price > 0 ? price : null; // 0 is a placeholder, not a price
}

function readStock(value: unknown): boolean | null {
  if (typeof value !== 'string') return null;
  if (/(OutOfStock|SoldOut|Discontinued)$/i.test(value)) return false;
  return /(InStock|LimitedAvailability|OnlineOnly|PreOrder|BackOrder)$/i.test(value) || null;
}

const readImage = (value: unknown): string | null => {
  const first = [value].flat()[0] as string | Json | undefined;
  return typeof first === 'object' ? text(first?.url ?? first?.contentUrl) : text(first);
};

function readOffers(product: Json) {
  return list(product.offers)
    .flatMap((offer) => (offer.offers ? [offer, ...list(offer.offers)] : [offer]))
    .map((offer) => {
      const spec = list(offer.priceSpecification)[0];
      return {
        url: text(offer.url) ?? text(product.url),
        price: readPrice(offer.price ?? offer.lowPrice ?? spec?.price),
        currency: text(offer.priceCurrency ?? spec?.priceCurrency),
        inStock: readStock(offer.availability),
      };
    });
}

/** Reads schema.org Product data. */
export function extractJsonLd(html: string, pageUrl: string): Partial<Product> {
  const $ = load(html);
  const products = $('script[type="application/ld+json"]')
    .toArray()
    .flatMap((script) => {
      try {
        return list(JSON.parse($(script).text()));
      } catch {
        return []; // One broken block shouldn't hide the others.
      }
    })
    .flatMap((entry) => [entry, ...list(entry['@graph']), ...list(entry.mainEntity)])
    .filter((entry) => hasType(entry, 'Product') || hasType(entry, 'ProductGroup'));

  const isThisPage = (url: string | null) => {
    const absolute = url && URL.parse(url, pageUrl);
    return !!absolute && canonicalUrl(absolute.href) === canonicalUrl(pageUrl);
  };
  const product = products.find((entry) => isThisPage(text(entry.url))) ?? products[0];
  if (!product) return {};

  // A page can list several variants. Prefer the one the link points to.
  const candidates = [product, ...list(product.hasVariant)];
  const offers = candidates.flatMap((source) =>
    readOffers(source).map((offer) => ({ ...offer, source })),
  );
  const variant = offers.find((offer) => offer.source !== product && isThisPage(offer.url));
  // Otherwise it's a "from" price: the cheapest offer.
  const offer =
    variant ??
    offers.filter((o) => o.price !== null).sort((a, b) => a.price! - b.price!)[0] ??
    offers[0];

  const named = variant?.source ?? product;
  return {
    title: text(named.name) ?? text(product.name),
    imageUrl:
      readImage(named.image) ??
      readImage(product.image) ??
      readImage(list(product.hasVariant)[0]?.image),
    price: offer?.price ?? null,
    currency: offer?.currency ?? null,
    inStock: offer?.inStock ?? null,
  };
}
