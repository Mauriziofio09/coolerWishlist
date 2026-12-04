import { Component, computed, input } from '@angular/core';
import { formatPrice } from '../core/format';
import { Item } from '../core/items';

/** The current price, with a tag for the change since the item was added. */
@Component({
  selector: 'app-item-price',
  template: `
    @if (price(); as price) {
      <span class="price">{{ price }}</span>
    } @else {
      <span class="none">No price</span>
    }
    @if (change(); as change) {
      <span class="tag" [class.down]="change.down">{{ change.text }}</span>
    }
  `,
  styles: `
    :host {
      display: flex;
      flex-wrap: wrap;
      align-items: center;
      gap: 4px 8px;
    }

    .price {
      font-weight: 600;
      font-variant-numeric: tabular-nums;
    }

    .none {
      color: var(--text-muted);
    }

    .tag {
      padding: 1px 7px;
      border-radius: 6px;
      background: color-mix(in srgb, var(--danger) 12%, transparent);
      color: var(--danger);
      font-size: 0.8125rem;
      font-weight: 600;

      &.down {
        background: color-mix(in srgb, var(--good) 12%, transparent);
        color: var(--good);
      }
    }
  `,
})
export class ItemPrice {
  readonly item = input.required<Item>();

  protected readonly price = computed(() => {
    const { currentPrice, currency } = this.item();
    return currentPrice === null ? null : formatPrice(currentPrice, currency);
  });

  protected readonly change = computed(() => {
    const { currentPrice, firstPrice } = this.item();
    if (currentPrice === null || !firstPrice) return null;
    const percent = Math.round((currentPrice / firstPrice - 1) * 100);
    if (!percent) return null;
    const down = percent < 0;
    return { down, text: `${down ? '−' : '+'}${Math.abs(percent)}%` };
  });
}
