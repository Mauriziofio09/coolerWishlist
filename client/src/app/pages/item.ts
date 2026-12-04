import { httpResource } from '@angular/common/http';
import { Component, computed, effect, inject, input, signal } from '@angular/core';
import { Router, RouterLink } from '@angular/router';
import { ItemForm } from '../components/item-form';
import { ItemImage } from '../components/item-image';
import { ItemPrice } from '../components/item-price';
import { PriceHistory } from '../components/price-history';
import { formatDate, formatDateTime, formatPrice } from '../core/format';
import { errorMessage } from '../core/http';
import { Item, Items, PriceCheck, STATUS_TEXT } from '../core/items';
import { Notifications } from '../core/notifications';

@Component({
  selector: 'app-item',
  imports: [RouterLink, ItemForm, ItemImage, ItemPrice, PriceHistory],
  host: { class: 'page', '(document:visibilitychange)': 'refresh()' },
  template: `
    <header>
      <a routerLink="/">‹ Wishlist</a>
      @if (item()) {
        <button class="plain" (click)="editing.set(true)">Edit</button>
      }
    </header>

    @if (loaded.error()) {
      <p class="error" role="alert">{{ errorMessage(loaded.error()) }}</p>
    }
    @if (item(); as item) {
      <main>
        <app-item-image [path]="item.imagePath" />
        <div>
          <p class="muted">{{ item.shop }}</p>
          <h1>{{ item.title }}</h1>
          <app-item-price [item]="item" />
          @if (item.targetPrice !== null) {
            <p class="muted">Alert at {{ formatPrice(item.targetPrice, item.currency) }}</p>
          }
          @if (item.note) {
            <p class="note">{{ item.note }}</p>
          }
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
              {{ STATUS_TEXT[item.status] }}
              @if (lastError(); as reason) {
                <span class="muted"><br />{{ reason }}</span>
              }
            }
          </p>
          <p class="muted">
            Added {{ formatDate(item.createdAt) }}
            @if (item.lastCheckedAt) {
              <br />Last checked {{ formatDateTime(item.lastCheckedAt) }}
            }
          </p>
          <button class="plain danger" (click)="error.set(''); confirm.showModal()">
            Delete item
          </button>
        </div>
        @if (checks.hasValue()) {
          <app-price-history [checks]="checks.value()" [currency]="item.currency" />
        }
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
    main {
      display: grid;
      gap: 24px;

      @media (min-width: 700px) {
        grid-template-columns: 1fr 1fr;
        gap: 48px;
      }

      > div {
        display: grid;
        align-content: start;
        justify-items: start;
        gap: 10px;
        min-width: 0;
      }
    }

    h1 {
      font-size: 1.5rem;
      overflow-wrap: anywhere;
    }

    app-item-price {
      font-size: 1.25rem;
    }

    .note {
      white-space: pre-line;
      overflow-wrap: anywhere;
    }

    .buttons {
      display: flex;
      flex-wrap: wrap;
      gap: 10px;
      margin: 10px 0 0;
    }

    app-price-history {
      grid-column: 1 / -1;
      min-width: 0;
      margin-top: 8px;
    }

    .actions {
      display: grid;
      grid-template-columns: 1fr 1fr;
      gap: 12px;
      margin-top: 20px;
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
