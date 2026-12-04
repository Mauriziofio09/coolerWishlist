import { Component, inject } from '@angular/core';
import { RouterLink } from '@angular/router';
import { ItemImage } from '../components/item-image';
import { formatDateTime, formatPrice } from '../core/format';
import { errorMessage } from '../core/http';
import { Notifications } from '../core/notifications';

@Component({
  selector: 'app-notifications',
  imports: [RouterLink, ItemImage],
  host: { class: 'page narrow' },
  template: `
    <header>
      <a routerLink="/">‹ Wishlist</a>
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
              <app-item-image [path]="entry.imagePath" />
              <span>
                <strong>{{ entry.title }}</strong>
                <br />
                {{ entry.type === 'target' ? 'Target price reached' : 'Price dropped' }}:
                {{ formatPrice(entry.newPrice, entry.currency) }}
                @if (entry.oldPrice !== null && entry.oldPrice > entry.newPrice) {
                  instead of {{ formatPrice(entry.oldPrice, entry.currency) }}
                }
                <br />
                <span class="muted">{{ formatDateTime(entry.createdAt) }}</span>
              </span>
              @if (!entry.readAt) {
                <i role="img" aria-label="Unread"></i>
              }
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
      margin: 16px 0 0;
      padding: 0;
      list-style: none;
    }

    li a {
      display: grid;
      grid-template-columns: 64px 1fr auto;
      align-items: center;
      gap: 14px;
      padding: 12px 0;
      border-bottom: 1px solid var(--fill);
      color: inherit;
      text-decoration: none;
      overflow-wrap: anywhere;

      &:active {
        opacity: 0.7;
      }
    }

    strong {
      font-weight: 600;
    }

    i {
      width: 10px;
      height: 10px;
      border-radius: 50%;
      background: var(--accent);
    }
  `,
})
export class NotificationsPage {
  protected readonly notifications = inject(Notifications);
  protected readonly list = this.notifications.list;
  protected readonly errorMessage = errorMessage;
  protected readonly formatPrice = formatPrice;
  protected readonly formatDateTime = formatDateTime;

  constructor() {
    this.list.reload();
  }
}
