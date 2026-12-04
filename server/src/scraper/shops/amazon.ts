import { load } from 'cheerio';
import { parsePrice } from '../price.ts';
import { RefusedError, type Shop } from '../types.ts';

export const amazon: Shop = {
  matches: (url) => /(^|\.)amazon\.de$/.test(url.hostname),

  // Without this, the currency depends on the country the server is in.
  cookies: { 'i18n-prefs': 'EUR' },

  parse(html) {
    const $ = load(html);
    if ($('form[action*="validateCaptcha"]').length) {
      throw new RefusedError('Amazon asked for a captcha instead of showing the page.');
    }
    // Only the main offer. Other prices on the page belong to other products.
    const price = $('#corePrice_feature_div .a-offscreen').first().text();
    const image = $('#landingImage');
    const unavailable = /nicht verfügbar|unavailable/i.test($('#availability').text());
    return {
      title: $('#productTitle').first().text().trim() || null,
      imageUrl: image.attr('data-old-hires') || image.attr('src') || null,
      price: parsePrice(price),
      currency: /€|EUR/.test(price) ? 'EUR' : /CHF/.test(price) ? 'CHF' : null,
      inStock: $('#add-to-cart-button').length ? true : unavailable ? false : null,
    };
  },
};
