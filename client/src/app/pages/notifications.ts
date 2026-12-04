import { Component, inject } from '@angular/core';
import { RouterLink } from '@angular/router';
import { Icon } from '../components/icon';
import { ItemImage } from '../components/item-image';
import { formatAmount, formatDateTime } from '../core/format';
import { errorMessage } from '../core/http';
import { Notifications } from '../core/notifications';

@Component({
  selector: 'app-notifications',
  imports: [RouterLink, Icon, ItemImage],
  host: { class: 'page narrow' },
  template: `
    <header>
      <a class="back" routerLink="/"><app-icon name="back" />Wishlist</a>
      @if (notifications.unread().length) {
        <button class="plain" (click)="notifications.markRead().subscribe()">
          Mark all as read
        </button>
      }
    </header>
    <h1>Notifications</h1>

    @if (list.error()) {
      <p class="error" role="alert">{{ errorMessage(list.error()) }}</p>
    }
    @if (notifications.all(); as all) {
      <ul>
        @for (entry of all; track entry.id) {
          <li>
            <a [routerLink]="['/items', entry.itemId]">
              <div class="thumb"><app-item-image [path]="entry.imagePath" /></div>
              <div>
                <h2>{{ entry.title }}</h2>
                <p>{{ entry.type === 'target' ? 'Target price reached' : 'Price dropped' }}</p>
                <p class="muted">{{ formatDateTime(entry.createdAt) }}</p>
              </div>
              <div class="label" [class.cheaper]="!entry.readAt">
                <strong>{{ formatAmount(entry.newPrice) }}</strong>
                <span class="muted">
                  {{ entry.currency }}
                  @if (entry.oldPrice !== null && entry.oldPrice > entry.newPrice) {
                    <span class="hidden">instead of</span>
                    <s>{{ formatAmount(entry.oldPrice) }}</s>
                  }
                </span>
                @if (!entry.readAt) {
                  <span class="hidden">Unread</span>
                }
              </div>
            </a>
          </li>
        } @empty {
          <li class="muted">Nothing yet. Price drops will show up here.</li>
        }
      </ul>
    } @else if (list.isLoading()) {
      <p class="loading">Loading…</p>
    }
  `,
  styles: `
    ul {
      margin: var(--space-5) 0 0;
      padding: 0;
      list-style: none;
    }

    li a {
      display: grid;
      grid-template-columns: 64px minmax(0, 1fr) auto;
      align-items: center;
      gap: var(--space-3);
      padding: var(--space-3) 0;
      border-top: 1px solid var(--hairline);
      text-decoration: none;
      overflow-wrap: anywhere;
    }

    h2 {
      display: -webkit-box;
      overflow: hidden;
      font-size: var(--text-m);
      -webkit-box-orient: vertical;
      -webkit-line-clamp: 2;
    }

    li p {
      font-size: var(--text-s);
      line-height: 1.35;
    }

    .label {
      gap: 0;
      padding: var(--space-2) var(--space-3);
      container-type: normal;
    }

    strong {
      font: 800 2rem / 1 var(--font-display);
      font-variant-numeric: tabular-nums;
    }

    .label .muted {
      font-size: var(--text-xs);
    }
  `,
})
export class NotificationsPage {
  protected readonly notifications = inject(Notifications);
  protected readonly list = this.notifications.list;
  protected readonly errorMessage = errorMessage;
  protected readonly formatAmount = formatAmount;
  protected readonly formatDateTime = formatDateTime;

  constructor() {
    this.list.reload();
  }
}
