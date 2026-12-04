import { DatePipe } from '@angular/common';
import { httpResource } from '@angular/common/http';
import { Component, computed, inject, input, signal } from '@angular/core';
import { Router, RouterLink } from '@angular/router';
import { ItemForm } from '../components/item-form';
import { ItemImage } from '../components/item-image';
import { ItemPrice } from '../components/item-price';
import { errorMessage } from '../core/http';
import { Item, Items } from '../core/items';

@Component({
  selector: 'app-item',
  imports: [DatePipe, RouterLink, ItemForm, ItemImage, ItemPrice],
  host: { class: 'page' },
  template: `
    <header>
      <a routerLink="/">‹ Wishlist</a>
      @if (item()) {
        <button class="plain" (click)="editing.set(true)">Edit</button>
      }
    </header>

    @if (item(); as item) {
      <main>
        <app-item-image [path]="item.imagePath" />
        <div>
          <p class="muted">
            {{ item.shop }}{{ item.status === 'out_of_stock' ? ' · Out of stock' : '' }}
          </p>
          <h1>{{ item.title }}</h1>
          <app-item-price [item]="item" />
          @if (item.note) {
            <p class="note">{{ item.note }}</p>
          }
          <a class="button" [href]="item.url" target="_blank" rel="noopener">
            Open at {{ item.shop }}
          </a>
          <p class="muted">Added {{ item.createdAt | date: 'd MMMM y' : 'Europe/Zurich' }}</p>
          <button class="plain danger" (click)="error.set(''); confirm.showModal()">
            Delete item
          </button>
        </div>
      </main>

      @if (editing()) {
        <app-item-form
          [draft]="{ draft: item }"
          (saved)="loaded.set($event)"
          (closed)="editing.set(false)"
        />
      }
    } @else if (loaded.error()) {
      <p class="error" role="alert">{{ errorMessage(loaded.error()) }}</p>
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
    header {
      display: flex;
      align-items: center;
      justify-content: space-between;
      min-height: 48px;
      margin-bottom: 12px;

      a {
        padding: 10px 0;
        text-decoration: none;
      }
    }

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

    .muted {
      color: var(--text-muted);
      font-size: 0.9rem;
    }

    .note {
      white-space: pre-line;
      overflow-wrap: anywhere;
    }

    .button {
      margin: 10px 0;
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

  /** From the route. */
  readonly id = input.required<string>();
  protected readonly loaded = httpResource<Item>(() => `/api/items/${this.id()}`);

  /** Shows what the list already knows while the item is loading. */
  protected readonly item = computed(() => {
    if (this.loaded.hasValue()) return this.loaded.value();
    const { list } = this.items;
    if (this.loaded.error() || !list.hasValue()) return undefined;
    return list.value().find((item) => item.id === Number(this.id()));
  });

  protected readonly editing = signal(false);
  protected readonly error = signal('');

  protected remove() {
    this.items.remove(Number(this.id())).subscribe({
      next: () => this.router.navigateByUrl('/', { replaceUrl: true }),
      error: (error) => this.error.set(errorMessage(error)),
    });
  }
}
