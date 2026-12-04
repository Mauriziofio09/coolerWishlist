import { HttpErrorResponse, httpResource } from '@angular/common/http';
import { Component, computed, effect, inject, signal, untracked } from '@angular/core';
import { RouterLink } from '@angular/router';
import { Icon } from '../components/icon';
import { ItemForm } from '../components/item-form';
import { ItemImage } from '../components/item-image';
import { ItemPrice } from '../components/item-price';
import { errorMessage } from '../core/http';
import { Draft, Item, Items, STATUS_TEXT, Sort, isCheaper } from '../core/items';
import { Notifications } from '../core/notifications';

const ORDER: Record<Sort, (item: Item) => number> = {
  newest: () => 0, // already sorted by the server
  price: ({ currentPrice }) => currentPrice ?? Infinity,
  drop: ({ currentPrice, firstPrice }) =>
    currentPrice !== null && firstPrice ? currentPrice / firstPrice : Infinity,
};

@Component({
  selector: 'app-list',
  imports: [RouterLink, Icon, ItemForm, ItemImage, ItemPrice],
  host: { class: 'page', '(document:visibilitychange)': 'catchUp()' },
  template: `
    <header>
      <h1>Wishlist</h1>
      @if (items.all()?.length) {
        <button
          class="icon"
          aria-label="Check all prices"
          title="Check all prices"
          [disabled]="!!progress()"
          (click)="checkAll()"
        >
          <app-icon name="refresh" [class.spinning]="!!progress()" />
        </button>
      }
      <a
        class="button icon"
        routerLink="/notifications"
        [attr.aria-label]="'Notifications, ' + unread() + ' unread'"
      >
        <app-icon name="bell" />
        @if (unread()) {
          <b>{{ unread() }}</b>
        }
      </a>
      <a class="button icon" routerLink="/settings" aria-label="Settings">
        <app-icon name="settings" />
      </a>
    </header>

    <main>
      @if (items.all(); as all) {
        @if (all.length > 1) {
          <div class="tools">
            <app-icon name="search" />
            <input
              #search
              type="search"
              aria-label="Search"
              placeholder="Search"
              autocomplete="off"
              [value]="items.search()"
              (input)="items.search.set(search.value)"
            />
            <select #sort aria-label="Sort by" (change)="items.sort.set($any(sort.value))">
              @for (option of sortOptions; track option.value) {
                <option [value]="option.value" [selected]="option.value === items.sort()">
                  {{ option.label }}
                </option>
              }
            </select>
          </div>
        }
      }
      <p class="muted" role="status">
        @if (progress(); as progress) {
          Checking prices: {{ progress.done + 1 }} of {{ progress.total }}…
        }
      </p>
      @if (list.error()) {
        <p class="error" role="alert">
          {{ errorMessage(list.error()) }}
          <button class="plain" (click)="catchUp()">Refresh</button>
        </p>
      }

      @if (items.all(); as all) {
        @if (visible().length) {
          <ul class="shelf" [class.intro]="intro()">
            @for (item of visible(); track item.id) {
              <li>
                <a [routerLink]="['/items', item.id]" [style.--i]="$index">
                  <div class="bay"><app-item-image [path]="item.imagePath" /></div>
                  <div class="rail">
                    @if (item.dropped) {
                      <span class="wobbler">Price dropped</span>
                    }
                    <div class="label" [class.cheaper]="isCheaper(item)">
                      <div>
                        <h2>{{ item.title }}</h2>
                        <p class="muted">
                          {{ item.shop
                          }}{{ item.status === 'ok' ? '' : ' · ' + STATUS_TEXT[item.status] }}
                        </p>
                      </div>
                      <app-item-price [item]="item" />
                    </div>
                  </div>
                </a>
              </li>
            }
          </ul>
        } @else {
          <div class="shelf">
            <div class="bay vacant"></div>
            <div class="rail">
              <div class="label message">
                @if (all.length) {
                  <h2>Nothing matches “{{ items.search() }}”.</h2>
                  <button class="secondary" (click)="items.search.set('')">Clear search</button>
                } @else {
                  <h2>Your wishlist is empty.</h2>
                  <p class="muted">Paste a product link below to add something.</p>
                }
              </div>
            </div>
          </div>
        }
      } @else if (!list.error()) {
        <ul class="shelf loading" role="status" aria-label="Loading">
          @for (card of [1, 2, 3, 4]; track card) {
            <li>
              <div class="bay vacant"></div>
              <div class="rail"><div class="label blank"></div></div>
            </li>
          }
        </ul>
      }
    </main>

    <div class="dock">
      <div role="alert">
        @if (error()) {
          <p class="error">
            {{ error() }}
            @if (duplicateId(); as id) {
              <a [routerLink]="['/items', id]">Open it</a>
            }
          </p>
        }
      </div>
      <form novalidate (submit)="add($event, link)">
        <input
          #link
          type="url"
          aria-label="Product link"
          placeholder="Paste a product link"
          autocomplete="off"
          enterkeyhint="go"
        />
        <button [disabled]="adding()">{{ adding() ? 'Adding…' : 'Add' }}</button>
      </form>
    </div>

    @if (draft(); as item) {
      <app-item-form [draft]="item" (saved)="added(link)" (closed)="draft.set(null)" />
    }
  `,
  styles: `
    :host {
      padding-bottom: calc(140px + env(safe-area-inset-bottom));
    }

    h1 {
      flex: 1;
    }

    header b {
      position: absolute;
      top: 1px;
      right: 0;
      min-width: 20px;
      padding: 0 5px;
      border-radius: 10px;
      background: var(--drop);
      color: var(--on-drop);
      font-size: var(--text-xs);
      line-height: 20px;
      text-align: center;
    }

    .tools {
      display: grid;
      grid-template-columns: auto minmax(0, 1fr) auto;
      align-items: center;

      app-icon {
        color: var(--text-muted);
      }

      input,
      select {
        border-color: transparent;
        background-color: transparent;
      }

      select {
        width: auto;
        padding-right: 26px;
        background-position: right 0 center;
        field-sizing: content;
        font-weight: 600;
      }
    }

    ul {
      display: grid;
      grid-template-columns: repeat(2, minmax(0, 1fr));
      column-gap: var(--space-3);
      margin-block: 0;

      @media (min-width: 700px) {
        grid-template-columns: repeat(3, minmax(0, 1fr));
        column-gap: var(--space-5);
      }

      @media (min-width: 1000px) {
        grid-template-columns: repeat(4, minmax(0, 1fr));
      }
    }

    /* Bays and rails line up across a row, however long the titles are. */
    li a:focus-visible {
      outline: none;

      .label {
        outline: 3px solid var(--primary);
        outline-offset: 3px;
      }
    }

    li,
    li a {
      display: grid;
      grid-row: span 2;
      grid-template-rows: subgrid;
      row-gap: 0;
      min-width: 0;
      text-decoration: none;
    }

    .bay app-item-image {
      width: 78%;
    }

    .vacant {
      min-height: 190px;
    }

    .blank {
      height: 118px;
    }

    .message {
      justify-items: start;
      max-width: 420px;
      padding: var(--space-5);
    }

    li h2 {
      display: -webkit-box;
      overflow: hidden;
      font-size: var(--text-s);
      overflow-wrap: anywhere;
      -webkit-box-orient: vertical;
      -webkit-line-clamp: 2;
    }

    li .muted {
      font-size: var(--text-xs);
      line-height: 1.3;
    }

    /* The round signs that stick out from shop shelves. */
    .wobbler {
      position: absolute;
      z-index: 1;
      top: -46px;
      right: 0;
      display: grid;
      place-items: center;
      width: 56px;
      height: 56px;
      border-radius: 50%;
      background: var(--drop);
      box-shadow: var(--shadow-lifted);
      color: var(--on-drop);
      font: 800 1rem / 0.9 var(--font-display);
      text-align: center;
      rotate: 8deg;
    }

    .dock {
      position: fixed;
      z-index: 2;
      inset: auto max(var(--gutter), 50% - 290px) calc(var(--space-4) + env(safe-area-inset-bottom));

      form {
        display: grid;
        grid-template-columns: minmax(0, 1fr) auto;
        gap: var(--space-2);
        padding: 6px;
        border-radius: 14px;
        background: var(--bar);
        box-shadow: var(--shadow-float);
        color: var(--on-bar);
      }

      input {
        border-color: transparent;
        background: transparent;

        &::placeholder {
          color: var(--on-bar-muted);
        }
      }

      :focus-visible {
        outline-color: var(--on-bar);
        outline-offset: -3px;
      }

      button {
        background: var(--on-bar);
        color: #101b2d;

        &:focus-visible {
          outline-color: #101b2d;
        }
      }

      .error {
        margin-bottom: var(--space-2);
        padding: var(--space-3) var(--space-4);
        border-radius: var(--radius-control);
        background: var(--surface);
        box-shadow: var(--shadow-float);
      }
    }

    @media (prefers-reduced-motion: no-preference) {
      .spinning {
        animation: spin 1.2s linear infinite;
      }

      .label {
        transition:
          translate var(--slow) var(--ease),
          box-shadow var(--slow) var(--ease);
      }

      a:active .label {
        translate: 0 2px;
      }

      .wobbler {
        transform-origin: 50% 120%;
        animation: wobble 1.1s 0.5s var(--ease);
      }

      .intro a {
        .label,
        .bay app-item-image {
          animation: rise var(--slow) calc(min(var(--i), 8) * 45ms) var(--ease) backwards;
        }
      }
    }

    @media (hover: hover) {
      a:hover .label {
        translate: 0 -4px;
        box-shadow: var(--shadow-lifted);
      }
    }

    @keyframes spin {
      to {
        rotate: 1turn;
      }
    }

    @keyframes rise {
      from {
        translate: 0 24px;
      }
    }

    @keyframes wobble {
      20% {
        transform: rotate(-14deg);
      }
      45% {
        transform: rotate(9deg);
      }
      70% {
        transform: rotate(-4deg);
      }
    }
  `,
})
export class ListPage {
  protected readonly items = inject(Items);
  private readonly notifications = inject(Notifications);
  protected readonly list = this.items.list;
  protected readonly unread = computed(() => this.notifications.unread().length);
  protected readonly errorMessage = errorMessage;
  protected readonly STATUS_TEXT = STATUS_TEXT;
  protected readonly isCheaper = isCheaper;

  /** The entrance plays once, when the app opens. Searching and sorting don't repeat it. */
  private readonly firstVisit = !this.items.all();
  protected readonly intro = computed(
    () => this.firstVisit && !this.items.search() && this.items.sort() === 'newest',
  );

  protected readonly sortOptions: { value: Sort; label: string }[] = [
    { value: 'newest', label: 'Newest' },
    { value: 'price', label: 'Lowest price' },
    { value: 'drop', label: 'Biggest drop' },
  ];

  /** Every word has to appear in the title, shop or note. */
  protected readonly visible = computed(() => {
    const words = this.items.search().toLowerCase().split(/\s+/);
    const order = ORDER[this.items.sort()];
    return (this.items.all() ?? [])
      .filter(({ title, shop, note }) => {
        const text = `${title} ${shop} ${note ?? ''}`.toLowerCase();
        return words.every((word) => text.includes(word));
      })
      .sort((a, b) => {
        const [first, second] = [order(a), order(b)];
        return first === second ? 0 : first - second;
      });
  });

  private readonly checks = httpResource<{ done: number; total: number }>(() => '/api/checks');
  /** Of the price check that's running, if any. */
  protected readonly progress = computed(() => {
    const progress = this.checks.hasValue() ? this.checks.value() : null;
    return progress?.total ? progress : null;
  });

  /** The content of the "Add" form, while it's open. */
  protected readonly draft = signal<Draft | null>(null);
  protected readonly adding = signal(false);
  protected readonly error = signal('');
  protected readonly duplicateId = signal<number | null>(null);

  constructor() {
    // Refreshes the list at the start, while prices are being checked, and once at the end.
    effect((onCleanup) => {
      const running = this.progress();
      untracked(() => this.refresh());
      if (!running) return;
      const timer = setTimeout(() => this.checks.reload(), 3000);
      onCleanup(() => clearTimeout(timer));
    });
  }

  protected add(event: Event, link: HTMLInputElement) {
    event.preventDefault();
    if (this.adding()) return;
    this.adding.set(true);
    this.error.set('');
    this.duplicateId.set(null);
    this.items.addFromLink(link.value).subscribe({
      next: (result) => {
        this.adding.set(false);
        if ('item' in result) this.added(link);
        else this.draft.set(result);
      },
      error: (error: HttpErrorResponse) => {
        this.adding.set(false);
        this.error.set(errorMessage(error));
        this.duplicateId.set(error.error?.itemId ?? null);
      },
    });
  }

  /** Clears the search too, so the new item is visible. */
  protected added(link: HTMLInputElement) {
    link.value = '';
    this.items.search.set('');
  }

  protected checkAll() {
    this.items.checkAllPrices().subscribe({
      next: () => this.checks.reload(),
      error: (error) => this.error.set(errorMessage(error)),
    });
  }

  /** The installed app stays open in the background, so it catches up when it's shown again. */
  protected catchUp() {
    if (document.hidden) return;
    this.checks.reload();
    this.refresh();
  }

  private refresh() {
    this.list.reload();
    this.notifications.list.reload();
  }
}
