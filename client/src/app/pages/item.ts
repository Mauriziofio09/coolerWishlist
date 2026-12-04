import { httpResource } from '@angular/common/http';
import { Component, computed, effect, inject, input, signal } from '@angular/core';
import { Router, RouterLink } from '@angular/router';
import { Icon } from '../components/icon';
import { ItemForm } from '../components/item-form';
import { ItemImage } from '../components/item-image';
import { ItemPrice } from '../components/item-price';
import { PriceHistory } from '../components/price-history';
import { formatDate, formatDateTime, formatPrice } from '../core/format';
import { errorMessage } from '../core/http';
import { Item, Items, PriceCheck, STATUS_TEXT, isCheaper } from '../core/items';
import { Notifications } from '../core/notifications';

@Component({
  selector: 'app-item',
  imports: [RouterLink, Icon, ItemForm, ItemImage, ItemPrice, PriceHistory],
  host: { class: 'page', '(document:visibilitychange)': 'refresh()' },
  template: `
    <header>
      <a class="back" routerLink="/"><app-icon name="back" />Wishlist</a>
      @if (item()) {
        <button class="plain" (click)="editing.set(true)">Edit</button>
      }
    </header>

    @if (loaded.error()) {
      <p class="error" role="alert">{{ errorMessage(loaded.error()) }}</p>
    }
    @if (item(); as item) {
      <main>
        <div class="shelf">
          <div class="bay"><app-item-image [path]="item.imagePath" /></div>
          <div class="rail">
            <div class="label" [class.cheaper]="isCheaper(item)">
              <div>
                <h1>{{ item.title }}</h1>
                <p class="muted">{{ item.shop }}</p>
              </div>
              <app-item-price [item]="item" />
              @if (item.targetPrice !== null) {
                <p class="muted">Alert at {{ formatPrice(item.targetPrice, item.currency) }}</p>
              }
            </div>
          </div>
        </div>

        <div class="details">
          <div class="buttons">
            <a class="button" [href]="item.url" target="_blank" rel="noopener">
              Open at {{ item.shop }}
            </a>
            <button class="secondary" [disabled]="checking()" (click)="check()">
              {{ checking() ? 'Checking…' : 'Check now' }}
            </button>
          </div>
          <p role="status">
            @if (checkError()) {
              <span class="error">{{ checkError() }}</span>
            } @else if (item.status !== 'ok') {
              <strong>{{ STATUS_TEXT[item.status] }}</strong>
              @if (lastError(); as reason) {
                <span class="muted"><br />{{ reason }}</span>
              }
            }
          </p>
          @if (item.note) {
            <p class="note">{{ item.note }}</p>
          }
          @if (checks.hasValue()) {
            <app-price-history [checks]="checks.value()" [currency]="item.currency" />
          }
          <footer>
            <p class="muted">
              Added {{ formatDate(item.createdAt) }}
              @if (item.lastCheckedAt) {
                <br />Last checked {{ formatDateTime(item.lastCheckedAt) }}
              }
            </p>
            <button class="plain danger" (click)="error.set(''); confirm.showModal()">
              Delete item
            </button>
          </footer>
        </div>
      </main>

      @if (editing()) {
        <app-item-form
          [draft]="{ draft: item }"
          (saved)="show($event)"
          (closed)="editing.set(false)"
        />
      }
    } @else if (!loaded.error()) {
      <p class="loading">Loading…</p>
    }

    <dialog #confirm aria-labelledby="confirm-title">
      <h2 id="confirm-title">Delete this item?</h2>
      <p class="muted">Its price history is deleted too.</p>
      <p class="error" role="alert">{{ error() }}</p>
      <div class="actions">
        <button class="secondary" (click)="confirm.close()">Cancel</button>
        <button class="destructive" (click)="remove()">Delete</button>
      </div>
    </dialog>
  `,
  styles: `
    .bay {
      padding-top: var(--space-5);

      app-item-image {
        width: min(62%, 340px);
      }
    }

    .label {
      --price-size: var(--text-hero);

      gap: var(--space-4);
      padding: var(--space-4);
    }

    h1 {
      font: 700 var(--text-l) / 1.2 var(--font);
      overflow-wrap: anywhere;
    }

    .details {
      display: grid;
      gap: var(--space-5);
      min-width: 0;
      padding-top: var(--space-5);

      > p:not(:has(*)) {
        display: none;
      }

      > .note {
        display: block;
      }
    }

    .buttons {
      display: grid;
      grid-template-columns: 1fr auto;
      gap: var(--space-3);
    }

    .note {
      white-space: pre-line;
      overflow-wrap: anywhere;
    }

    footer {
      display: flex;
      align-items: center;
      justify-content: space-between;
      gap: var(--space-4);
      padding-top: var(--space-4);
      border-top: 1px solid var(--hairline);
    }

    .actions {
      display: grid;
      grid-template-columns: 1fr 1fr;
      gap: var(--space-3);
      margin-top: var(--space-5);
    }

    @media (min-width: 900px) {
      main {
        display: grid;
        grid-template-columns: minmax(0, 1fr) minmax(0, 1fr);
        align-items: start;
        gap: var(--space-7);
      }

      .shelf {
        position: sticky;
        top: var(--space-5);
        margin: 0;
        padding: 0 var(--space-5);
        border-radius: var(--radius-panel);

        &::after {
          display: none;
        }
      }

      .details {
        padding-top: var(--space-3);
      }
    }
  `,
})
export class ItemPage {
  private readonly items = inject(Items);
  private readonly router = inject(Router);
  protected readonly errorMessage = errorMessage;
  protected readonly formatDate = formatDate;
  protected readonly formatDateTime = formatDateTime;
  protected readonly formatPrice = formatPrice;
  protected readonly STATUS_TEXT = STATUS_TEXT;
  protected readonly isCheaper = isCheaper;

  /** From the route. */
  readonly id = input.required<string>();
  protected readonly loaded = httpResource<Item>(() => `/api/items/${this.id()}`);

  protected readonly checks = httpResource<PriceCheck[]>(() => `/api/items/${this.id()}/checks`);

  /** Shows what the list already knows while the item is loading, or if that fails. */
  protected readonly item = computed(() => {
    if (this.loaded.hasValue()) return this.loaded.value();
    if (this.loaded.statusCode() === 404) return undefined;
    return this.items.all()?.find((item) => item.id === Number(this.id()));
  });

  protected readonly lastError = computed(() =>
    this.checks.hasValue() ? this.checks.value().at(-1)?.error : null,
  );

  protected readonly editing = signal(false);
  protected readonly checking = signal(false);
  protected readonly checkError = signal('');
  protected readonly error = signal('');

  constructor() {
    // Opening an item marks its notifications as read.
    const notifications = inject(Notifications);
    effect(() => {
      const id = Number(this.id());
      if (notifications.unread().some((entry) => entry.itemId === id)) {
        notifications.markRead(id).subscribe();
      }
    });
  }

  /** The installed app stays open in the background, so it catches up when it's shown again. */
  protected refresh() {
    if (document.hidden || this.editing()) return;
    this.loaded.reload();
    this.checks.reload();
  }

  protected show(item: Item) {
    this.loaded.set(item);
    this.checks.reload();
  }

  protected check() {
    this.checking.set(true);
    this.checkError.set('');
    this.items.checkPrice(Number(this.id())).subscribe({
      next: (item) => {
        this.checking.set(false);
        this.show(item);
      },
      error: (error) => {
        this.checking.set(false);
        this.checkError.set(errorMessage(error));
      },
    });
  }

  protected remove() {
    this.items.remove(Number(this.id())).subscribe({
      next: () => this.router.navigateByUrl('/', { replaceUrl: true }),
      error: (error) => this.error.set(errorMessage(error)),
    });
  }
}
