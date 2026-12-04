import { HttpErrorResponse, httpResource } from '@angular/common/http';
import { Component, computed, effect, inject, signal, untracked } from '@angular/core';
import { RouterLink } from '@angular/router';
import { ItemForm } from '../components/item-form';
import { ItemImage } from '../components/item-image';
import { ItemPrice } from '../components/item-price';
import { errorMessage } from '../core/http';
import { Draft, Items, STATUS_TEXT } from '../core/items';
import { Notifications } from '../core/notifications';

@Component({
  selector: 'app-list',
  imports: [RouterLink, ItemForm, ItemImage, ItemPrice],
  host: { class: 'page', '(document:visibilitychange)': 'refresh()' },
  template: `
    <header>
      <h1>Wishlist</h1>
      <a routerLink="/notifications" [attr.aria-label]="'Notifications, ' + unread() + ' unread'">
        <svg viewBox="0 0 24 24" aria-hidden="true">
          <path d="M6 16V11a6 6 0 0 1 12 0v5l1.500 2h-15zM10 21h4" />
        </svg>
        @if (unread()) {
          <b>{{ unread() }}</b>
        }
      </a>
      <a routerLink="/settings" aria-label="Settings">
        <svg viewBox="0 0 24 24" aria-hidden="true">
          <path d="M4 7h9M19 7h1M4 17h1M11 17h9" />
          <circle cx="16" cy="7" r="2.500" />
          <circle cx="8" cy="17" r="2.500" />
        </svg>
      </a>
    </header>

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
    <p class="error" role="alert">
      {{ error() }}
      @if (duplicateId(); as id) {
        <a [routerLink]="['/items', id]">Open it</a>
      }
    </p>

    <main>
      <div class="tools">
        @if (progress(); as progress) {
          <span class="muted" role="status">
            Checking {{ progress.done + 1 }} of {{ progress.total }}…
          </span>
        } @else if (list.hasValue() && list.value().length) {
          <button class="plain" (click)="checkAll()">Check prices</button>
        }
      </div>
      @if (list.hasValue()) {
        <ul>
          @for (item of list.value(); track item.id) {
            <li>
              <a [routerLink]="['/items', item.id]">
                <app-item-image [path]="item.imagePath" />
                @if (item.dropped) {
                  <span class="badge">Price dropped</span>
                }
                <h2>{{ item.title }}</h2>
                <p>
                  {{ item.shop }}{{ item.status === 'ok' ? '' : ' · ' + STATUS_TEXT[item.status] }}
                </p>
                <app-item-price [item]="item" />
              </a>
            </li>
          } @empty {
            <li class="message">Your wishlist is empty. Paste a link above to add something.</li>
          }
        </ul>
      } @else if (list.error()) {
        <div class="message" role="alert">
          <p>{{ errorMessage(list.error()) }}</p>
          <button class="plain" (click)="list.reload()">Try again</button>
        </div>
      }
    </main>

    @if (draft(); as item) {
      <app-item-form [draft]="item" (saved)="link.value = ''" (closed)="draft.set(null)" />
    }
  `,
  styles: `
    header a {
      position: relative;
      display: grid;
      place-items: center;
      width: 44px;
      height: 44px;
      padding: 0;
    }

    svg {
      width: 25px;
      fill: none;
      stroke: currentColor;
      stroke-width: 1.75;
      stroke-linecap: round;
      stroke-linejoin: round;
    }

    b {
      position: absolute;
      top: 3px;
      right: 2px;
      min-width: 19px;
      padding: 0 5px;
      border-radius: 10px;
      background: var(--danger);
      color: var(--on-accent);
      font-size: 0.75rem;
      line-height: 19px;
      text-align: center;
    }

    .tools {
      display: flex;
      align-items: center;
      justify-content: flex-end;
      min-height: 48px;
    }

    .badge {
      position: absolute;
      top: 8px;
      left: 8px;
      padding: 3px 9px;
      border-radius: 8px;
      background: var(--good);
      color: var(--on-accent);
      font-size: 0.8125rem;
      font-weight: 600;
    }

    h1 {
      flex: 1;
    }

    form {
      display: flex;
      gap: 10px;
      max-width: 620px;
      margin: 12px 0;
    }

    ul {
      display: grid;
      grid-template-columns: repeat(auto-fill, minmax(min(150px, 100%), 1fr));
      gap: 28px 16px;
      margin: 0;
      padding: 0;
      list-style: none;

      @media (min-width: 700px) {
        grid-template-columns: repeat(auto-fill, minmax(220px, 1fr));
        gap: 40px 24px;
      }
    }

    li a {
      position: relative;
      display: block;
      border-radius: var(--radius);
      color: inherit;
      text-decoration: none;

      &:active {
        opacity: 0.7;
      }
    }

    h2 {
      display: -webkit-box;
      overflow: hidden;
      margin-top: 10px;
      font-size: 1rem;
      font-weight: 500;
      line-height: 1.3;
      overflow-wrap: anywhere;
      -webkit-box-orient: vertical;
      -webkit-line-clamp: 2;
    }

    li p {
      margin: 2px 0 4px;
      color: var(--text-muted);
      font-size: 0.9rem;
    }

    .message {
      grid-column: 1 / -1;
      padding: 18vh 0;
      color: var(--text-muted);
      text-align: center;
      text-wrap: balance;
    }
  `,
})
export class ListPage {
  private readonly items = inject(Items);
  private readonly notifications = inject(Notifications);
  protected readonly list = this.items.list;
  protected readonly unread = computed(() => this.notifications.unread().length);
  protected readonly errorMessage = errorMessage;
  protected readonly STATUS_TEXT = STATUS_TEXT;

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
        if ('item' in result) link.value = '';
        else this.draft.set(result);
      },
      error: (error: HttpErrorResponse) => {
        this.adding.set(false);
        this.error.set(errorMessage(error));
        this.duplicateId.set(error.error?.itemId ?? null);
      },
    });
  }

  protected checkAll() {
    this.items.checkAllPrices().subscribe({
      next: () => this.checks.reload(),
      error: (error) => this.error.set(errorMessage(error)),
    });
  }

  protected refresh() {
    if (document.hidden) return;
    this.list.reload();
    this.notifications.list.reload();
  }
}
