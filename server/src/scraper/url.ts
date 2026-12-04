const TRACKING =
  /^(utm_.*|ref|ref_.*|tag|gclid|gbraid|wbraid|fbclid|msclkid|mc_[ce]id|igshid|srsltid|wt_mc|awc)$/i;

/** Removes tracking parameters. Returns null if the text isn't an http(s) link. */
export function cleanUrl(text: string): string | null {
  const url = URL.parse(text.trim());
  if (!url || !/^https?:$/.test(url.protocol) || url.username || url.password) return null;

  for (const name of [...url.searchParams.keys()]) {
    if (TRACKING.test(name)) url.searchParams.delete(name);
  }
  url.hash = '';

  // Amazon puts the title and tracking into the path. Only the product ID matters.
  const asin = /\/(?:dp|gp\/product)\/([A-Z0-9]{10})(?=\/|$)/i.exec(url.pathname)?.[1];
  if (asin && /(^|\.)amazon\.[a-z.]+$/.test(url.hostname)) {
    url.pathname = `/dp/${asin.toUpperCase()}`;
    url.search = '';
  }
  return url.href;
}

/** The same for all spellings of a link. Only for finding duplicates, not for opening. */
export function canonicalUrl(cleanedUrl: string): string {
  const url = new URL(cleanedUrl);
  url.searchParams.sort();
  // Galaxus and Digitec translate the rest of the path.
  if (/(^|\.)(galaxus|digitec)\.ch$/.test(url.hostname)) {
    url.pathname = url.pathname.replace(/^.*\/product\/(?:.*-)?(\d+)$/, '/product/$1');
  }
  return url.host.replace(/^www\./, '') + url.pathname.replace(/\/+$/, '') + url.search;
}

/** "https://www.galaxus.ch/..." becomes "Galaxus". */
export function shopName(url: string): string {
  const { hostname } = new URL(url);
  const name = hostname.split('.').at(-2) ?? hostname;
  return name.charAt(0).toUpperCase() + name.slice(1);
}
