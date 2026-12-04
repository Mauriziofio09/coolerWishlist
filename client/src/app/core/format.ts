const number = new Intl.NumberFormat('de-CH', { minimumFractionDigits: 2 });

/** 129995 becomes "1'299.95". */
export const formatAmount = (cents: number) => number.format(cents / 100).replaceAll('’', "'");

/** The space doesn't break, so the currency stays next to the amount. */
export const formatPrice = (cents: number, currency: string) =>
  `${currency} ${formatAmount(cents)}`;

const day = new Intl.DateTimeFormat('en-GB', { dateStyle: 'medium', timeZone: 'Europe/Zurich' });
const time = new Intl.DateTimeFormat('en-GB', {
  dateStyle: 'medium',
  timeStyle: 'short',
  timeZone: 'Europe/Zurich',
});

export const formatDate = (iso: string) => day.format(new Date(iso));
export const formatDateTime = (iso: string) => time.format(new Date(iso));
