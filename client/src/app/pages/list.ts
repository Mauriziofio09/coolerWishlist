import { Component, inject, signal } from '@angular/core';
import { Router, RouterLink } from '@angular/router';
import { ItemForm } from '../components/item-form';
import { ItemImage } from '../components/item-image';
import { ItemPrice } from '../components/item-price';
import { Auth } from '../core/auth';
import { errorMessage } from '../core/http';
import { Item, Items } from '../core/items';

@Component({
  selector: 'app-list',
  imports: [RouterLink, ItemForm, ItemImage, ItemPrice],
  host: { class: 'page' },
  template: `
    <header>
      <h1>Wishlist</h1>
      <button class="plain" (click)="logout()">Log out</button>
    </header>

    <form novalidate (submit)="add($event, link.value)">
      <input
        #link
        type="url"
        aria-label="Product link"
        placeholder="Paste a product link"
        autocomplete="off"
        enterkeyhint="go"
      />
      <button>Add</button>
    </form>

    <main>
      @if (list.hasValue()) {
        <ul>
          @for (item of list.value(); track item.id) {
            <li>
              <a [routerLink]="['/items', item.id]">
                <app-item-image />
                <h2>{{ item.title }}</h2>
                <p>{{ item.shop }}</p>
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
      @if (logoutError()) {
        <p class="error" role="alert">{{ logoutError() }}</p>
      }
    </main>

    @if (draft(); as item) {
      <app-item-form [item]="item" (saved)="link.value = ''" (closed)="draft.set(null)" />
    }
  `,
  styles: `
    header {
      display: flex;
      align-items: center;
      justify-content: space-between;
    }

    form {
      display: flex;
      gap: 10px;
      max-width: 620px;
      margin: 12px 0 28px;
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
  private readonly auth = inject(Auth);
  private readonly router = inject(Router);
  protected readonly list = inject(Items).list;
  protected readonly errorMessage = errorMessage;

  /** The item in the "Add" form, while it's open. */
  protected readonly draft = signal<Partial<Item> | null>(null);
  protected readonly logoutError = signal('');

  constructor() {
    this.list.reload(); // does nothing if it's already loading
  }

  protected add(event: Event, url: string) {
    event.preventDefault();
    this.draft.set({ url: url.trim() });
  }

  protected logout() {
    this.auth.logout().subscribe({
      next: () => this.router.navigateByUrl('/login'),
      error: (error) => this.logoutError.set(errorMessage(error)),
    });
  }
}
