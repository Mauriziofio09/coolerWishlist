/**
 * Runs on a shop's page when the bookmark is tapped. It reads the product data the browser has
 * already loaded and opens Wishlist with it. The part after # never reaches a server log.
 */
const code = (origin: string) => `(() => {
  const tags = document.querySelectorAll(
    'title, meta[property], meta[itemprop], script[type="application/ld+json"]'
  );
  const html = [...tags]
    .filter((tag) => tag.tagName !== 'SCRIPT' || tag.text.includes('Product'))
    .map((tag) => tag.outerHTML)
    .join('');
  const page = JSON.stringify({ url: location.href, html });
  const target = '${origin}/clip#' + encodeURIComponent(page);
  window.open(target) || (location.href = target);
})()`;

export const bookmarklet = (origin: string) =>
  'javascript:' + encodeURIComponent(code(origin).replace(/\s*\n\s*/g, ' '));
