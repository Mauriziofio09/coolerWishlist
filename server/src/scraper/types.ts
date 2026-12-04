export interface Product {
  title: string | null;
  imageUrl: string | null;
  /** In Rappen/cents. */
  price: number | null;
  currency: string | null;
  /** null = the page doesn't say. */
  inStock: boolean | null;
}

export interface Page {
  html: string;
  /** After redirects. */
  url: string;
}

/** A shop whose pages need more than the generic extractors. */
export interface Shop {
  matches(url: URL): boolean;
  parse(html: string, url: string): Partial<Product>;
  /** Sent with each request, e.g. to choose a currency. */
  cookies?: Record<string, string>;
}

/** An expected problem. The message is shown to the user. */
export class ScrapeError extends Error {}

/** The shop doesn't let automatic requests in. The bookmark button still works there. */
export class RefusedError extends ScrapeError {}
