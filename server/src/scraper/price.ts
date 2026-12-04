// "1'299.95", "1.299,95", "1 299.–", "49,90" ... The same thousands separator must repeat.
const PRICE =
  /(?<!\d[.,'’]?)(\d{1,3}(?:(['’.,\s])\d{3})(?:\2\d{3})*|\d+)(?:[.,](?:(\d{1,2})|[-–—]+))?(?![.,'’]?\d)/;

/** Reads the first price in a text and returns it in Rappen/cents, or null. */
export function parsePrice(text: string): number | null {
  const match = PRICE.exec(text);
  if (!match) return null;
  const whole = match[1]!.replace(/\D/g, '');
  const cents = (match[3] ?? '').padEnd(2, '0');
  const price = Number(whole + cents);
  return Number.isSafeInteger(price) ? price : null;
}

const number = new Intl.NumberFormat('de-CH', { minimumFractionDigits: 2 });
/** 129995 becomes "CHF 1'299.95". */
export const formatPrice = (cents: number, currency: string) =>
  `${currency} ${number.format(cents / 100).replaceAll('’', "'")}`;
