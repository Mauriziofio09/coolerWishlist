import { extractProduct, findShop } from './extract.ts';
import { fetchWithBrowser } from './fetchers/browser.ts';
import { download } from './fetchers/http.ts';
import type { Product } from './types.ts';

export { ScrapeError, type Product } from './types.ts';
export type ScrapeResult = Product & { url: string };
export type Scrape = (url: string) => Promise<ScrapeResult>;

async function scrapeWithHttp(url: string): Promise<ScrapeResult> {
  const { body, url: finalUrl } = await download(url, {
    accept: 'text/html',
    maxBytes: 8_000_000,
    cookies: findShop(url)?.cookies,
  });
  return { ...extractProduct({ html: body.toString(), url: finalUrl }), url: finalUrl };
}

async function scrapeWithBrowser(url: string): Promise<ScrapeResult> {
  const page = await fetchWithBrowser(url, findShop(url)?.cookies);
  return { ...extractProduct(page), url: page.url };
}

/** Plain requests first. The browser is only used if it's enabled and no price was found. */
export function createScraper({ playwright }: { playwright: boolean }): Scrape {
  if (!playwright) return scrapeWithHttp;
  return async (url) => {
    const plain = await scrapeWithHttp(url).catch((error: Error) => error);
    if (!(plain instanceof Error) && plain.price !== null) return plain;
    try {
      return await scrapeWithBrowser(url);
    } catch (error) {
      if (plain instanceof Error) throw error;
      return plain;
    }
  };
}
