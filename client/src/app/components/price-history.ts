import { Component, computed, input, signal } from '@angular/core';
import { formatAmount, formatDate, formatDateTime, formatPrice } from '../core/format';
import { PriceCheck, STATUS_TEXT } from '../core/items';

type Priced = PriceCheck & { price: number };

/** Price chart with lowest, highest and current price, and a list of all checks. */
@Component({
  selector: 'app-price-history',
  template: `
    <h2>Price history</h2>

    @if (stats(); as stats) {
      <dl>
        @for (stat of stats; track stat.label) {
          <div>
            <dt>{{ stat.label }}</dt>
            <dd>
              <span class="hidden">{{ currency() }}</span> {{ formatAmount(stat.check.price) }}
            </dd>
            <dd class="muted">{{ formatDate(stat.check.checkedAt) }}</dd>
          </div>
        }
      </dl>
    } @else {
      <p class="muted">No prices yet.</p>
    }

    @if (chart(); as chart) {
      <p class="readout" aria-hidden="true">{{ active()?.text }}</p>
      <div
        class="plot"
        tabindex="0"
        role="slider"
        aria-label="Price history. Use the arrow keys to go through the checks."
        aria-valuemin="1"
        [attr.aria-valuemax]="chart.points.length"
        [attr.aria-valuenow]="(active()?.index ?? chart.points.length - 1) + 1"
        [attr.aria-valuetext]="active()?.text ?? chart.points.at(-1)!.text"
        (pointerdown)="follow($event)"
        (pointermove)="follow($event)"
        (pointerleave)="activeIndex.set(null)"
        (blur)="activeIndex.set(null)"
        (keydown)="step($event)"
      >
        <svg viewBox="0 0 100 100" preserveAspectRatio="none" aria-hidden="true">
          @for (line of chart.grid; track line.y) {
            <line class="grid" x1="0" x2="100" [attr.y1]="line.y" [attr.y2]="line.y" />
          }
          <path [attr.d]="chart.path" />
          @if (active(); as point) {
            <line class="cross" y1="0" y2="100" [attr.x1]="point.x" [attr.x2]="point.x" />
          }
        </svg>
        @for (point of chart.dots; track point.index) {
          <i [style.left.%]="point.x" [style.top.%]="point.y"></i>
        }
        @if (active(); as point) {
          @if (point.y !== null) {
            <i [style.left.%]="point.x" [style.top.%]="point.y"></i>
          }
        }
      </div>
      <p class="dates muted" aria-hidden="true">
        <span>{{ formatDate(chart.points[0].check.checkedAt) }}</span>
        <span>{{ formatDate(chart.points.at(-1)!.check.checkedAt) }}</span>
      </p>
      @if (chart.hasGaps) {
        <p class="muted">Gaps in the line: there was no price to read.</p>
      }
    }

    @if (stats() && !chart()) {
      <p class="muted">The chart appears after the next price check.</p>
    }

    @if (checks().length) {
      <details>
        <summary>All checks</summary>
        <table>
          @for (check of latest(); track $index) {
            <tr>
              <td>{{ formatDateTime(check.checkedAt) }}</td>
              <td>{{ describe(check) }}</td>
            </tr>
          }
        </table>
        @if (checks().length > latest().length) {
          <p class="muted">Only the latest {{ latest().length }} are shown.</p>
        }
      </details>
    }
  `,
  styles: `
    :host {
      display: grid;
      gap: var(--space-3);
    }

    dl {
      display: grid;
      grid-template-columns: repeat(3, 1fr);
      gap: var(--space-3);
      margin: 0;
    }

    dt {
      color: var(--text-muted);
      font-size: var(--text-s);
    }

    dd {
      margin: 0;
      font: 800 2rem / 1.1 var(--font-display);
      font-variant-numeric: tabular-nums;

      &.muted {
        font: 400 var(--text-xs) / 1.4 var(--font);
      }
    }

    .readout {
      min-height: 1.45em;
      font-size: var(--text-s);
      font-variant-numeric: tabular-nums;
    }

    .plot {
      position: relative;
      height: 170px;
      margin: 0 var(--space-2);
      /* Sideways drags read the chart, vertical ones still scroll the page. */
      touch-action: pan-y;
      cursor: crosshair;
    }

    svg {
      position: absolute;
      width: 100%;
      height: 100%;
      overflow: visible;
      fill: none;
      stroke-linejoin: round;
      stroke-linecap: round;

      * {
        vector-effect: non-scaling-stroke;
      }
    }

    path {
      stroke: var(--text);
      stroke-width: 2.5;
    }

    .grid {
      stroke: var(--hairline);
    }

    .cross {
      stroke: var(--line);
    }

    i {
      position: absolute;
      width: 14px;
      height: 14px;
      border: 2.5px solid var(--text);
      border-radius: 50%;
      background: var(--surface);
      transform: translate(-50%, -50%);
    }

    .dates {
      display: flex;
      justify-content: space-between;
    }

    table {
      width: 100%;
      border-collapse: collapse;
      font-size: var(--text-s);
    }

    td {
      padding: var(--space-2) var(--space-3) var(--space-2) 0;
      border-top: 1px solid var(--hairline);
      vertical-align: top;

      &:first-child {
        color: var(--text-muted);
        white-space: nowrap;
      }
    }
  `,
})
export class PriceHistory {
  readonly checks = input.required<PriceCheck[]>();
  readonly currency = input.required<string>();

  protected readonly formatDate = formatDate;
  protected readonly formatDateTime = formatDateTime;
  protected readonly formatAmount = formatAmount;
  protected readonly activeIndex = signal<number | null>(null);

  /** Oldest first. Prices in a currency the item used earlier can't be compared. */
  private readonly comparable = computed(() =>
    this.checks().filter(({ price, currency }) => price === null || currency === this.currency()),
  );
  private readonly priced = computed(() =>
    this.comparable().filter((check): check is Priced => check.price !== null),
  );

  protected readonly latest = computed(() => this.checks().slice(-100).reverse());

  protected readonly stats = computed(() => {
    const priced = this.priced();
    if (!priced.length) return null;
    const pick = (better: (a: number, b: number) => boolean) =>
      priced.reduce((best, check) => (better(check.price, best.price) ? check : best));
    return [
      { label: 'Lowest', check: pick((a, b) => a < b) },
      { label: 'Highest', check: pick((a, b) => a > b) },
      { label: 'Current', check: priced.at(-1)! },
    ];
  });

  protected readonly chart = computed(() => {
    const priced = this.priced();
    if (priced.length < 2) return null;
    const checks = this.comparable();
    const start = Date.parse(checks[0].checkedAt);
    const duration = Date.parse(checks.at(-1)!.checkedAt) - start || 1;
    const prices = priced.map((check) => check.price);
    const low = Math.min(...prices);
    const range = Math.max(...prices) - low;
    const lastPriced = checks.indexOf(priced.at(-1)!);
    const toY = (price: number) => (range ? 95 - ((price - low) / range) * 90 : 50);

    const points = checks.map((check, index) => ({
      check,
      index,
      x: ((Date.parse(check.checkedAt) - start) / duration) * 100,
      y: check.price === null ? null : toY(check.price),
      text: `${formatDateTime(check.checkedAt)}: ${this.describe(check)}`,
    }));

    // A price holds until the next check, so the line has steps. Failed checks interrupt it.
    const path = points
      .map(({ x, y }, i) => {
        if (y === null) return '';
        const connected = i > 0 && points[i - 1].y !== null;
        return connected ? `H${x}V${y}` : `M${x} ${y}`;
      })
      .join('');

    return {
      points,
      path,
      // The latest price, and prices that aren't connected to any other.
      dots: points.filter(
        ({ y, index }) =>
          y !== null &&
          (index === lastPriced || (points[index - 1]?.y == null && points[index + 1]?.y == null)),
      ),
      grid: range ? [{ y: 5 }, { y: 95 }] : [{ y: 50 }],
      hasGaps: priced.length < checks.length,
    };
  });

  protected readonly active = computed(() => {
    const index = this.activeIndex();
    return index === null ? undefined : this.chart()?.points[index];
  });

  protected describe({ price, currency, status, error }: PriceCheck): string {
    const parts = [
      price !== null && currency && formatPrice(price, currency),
      status === 'manual' ? 'entered by hand' : STATUS_TEXT[status],
      error,
    ];
    return parts.filter(Boolean).join(' · ');
  }

  protected follow(event: PointerEvent) {
    const { left, width } = (event.currentTarget as HTMLElement).getBoundingClientRect();
    const x = ((event.clientX - left) / width) * 100;
    const points = this.chart()!.points;
    const nearest = points.reduce((best, point) =>
      Math.abs(point.x - x) < Math.abs(best.x - x) ? point : best,
    );
    this.activeIndex.set(nearest.index);
  }

  protected step(event: KeyboardEvent) {
    const last = this.chart()!.points.length - 1;
    const current = this.activeIndex() ?? last;
    const target = {
      ArrowLeft: current - 1,
      ArrowDown: current - 1,
      ArrowRight: current + 1,
      ArrowUp: current + 1,
      Home: 0,
      End: last,
    }[event.key];
    if (target === undefined) return;
    event.preventDefault();
    this.activeIndex.set(Math.min(last, Math.max(0, target)));
  }
}
