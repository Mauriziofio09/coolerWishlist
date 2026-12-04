import { Component, computed, input } from '@angular/core';
import { formatAmount, formatPrice } from '../core/format';
import { Item, priceChange } from '../core/items';

/** The price as on a shelf label, with the change since the item was added. */
@Component({
  selector: 'app-item-price',
  template: `
    @if (price(); as price) {
      <span class="hidden">{{ price.text }}</span>
      <span class="figure" aria-hidden="true" [style.--digits]="price.whole.length">
        {{ price.whole }}
        <span>
          <b>{{ price.cents }}</b>
          {{ item().currency }}
        </span>
      </span>
    } @else {
      <span class="none">No price</span>
    }
    @if (change(); as change) {
      <span class="change" [class.up]="change > 0">
        <s>{{ before() }}</s>
        <b>{{ change < 0 ? '−' : '+' }}{{ change < 0 ? -change : change }}%</b>
      </span>
    }
  `,
  styles: `
    :host {
      display: flex;
      flex-wrap: wrap;
      align-items: end;
      justify-content: space-between;
      gap: var(--space-2);
    }

    /* Shrinks if a long price wouldn't fit on its label. */
    .figure {
      display: flex;
      font: 800 min(var(--price-size, var(--text-price)), 100cqi / (var(--digits) * 0.4 + 0.55)) /
        0.76 var(--font-display);
      letter-spacing: -0.01em;
      white-space: nowrap;

      span {
        display: flex;
        flex-direction: column;
        justify-content: space-between;
        margin-left: 0.07em;
        font: 600 max(0.16em, 0.6875rem) / 0.8 var(--font);
        letter-spacing: 0;
      }

      b {
        font: 800 calc(var(--price-size, var(--text-price)) * 0.42) / 0.76 var(--font-display);
      }
    }

    .none {
      color: var(--text-muted);
    }

    .change {
      display: flex;
      gap: var(--space-2);
      font-size: var(--text-s);
      line-height: 1;

      s {
        color: var(--text-muted);
      }

      &.up b {
        color: var(--danger);
      }
    }
  `,
})
export class ItemPrice {
  readonly item = input.required<Item>();
  protected readonly change = computed(() => priceChange(this.item()));
  protected readonly before = computed(() => formatAmount(this.item().firstPrice ?? 0));

  protected readonly price = computed(() => {
    const { currentPrice, currency } = this.item();
    if (currentPrice === null) return null;
    const [whole, cents] = formatAmount(currentPrice).split('.');
    return { whole, cents, text: formatPrice(currentPrice, currency) };
  });
}
