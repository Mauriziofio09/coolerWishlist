import { Component, inject, signal } from '@angular/core';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { Icon } from '../components/icon';
import { ItemForm } from '../components/item-form';
import { errorMessage } from '../core/http';
import { Draft, Item, Items } from '../core/items';

/**
 * Opened by the bookmark button. Any website could open this address, so it never saves anything
 * by itself. It only fills in the form.
 */
@Component({
  selector: 'app-clip',
  imports: [RouterLink, Icon, ItemForm],
  host: { class: 'page' },
  template: `
    <header>
      <a class="back" routerLink="/"><app-icon name="back" />Wishlist</a>
    </header>
    @if (draft(); as draft) {
      <app-item-form [draft]="draft" (saved)="saved = $event" (closed)="leave()" />
    } @else if (error()) {
      <p class="error" role="alert">{{ error() }}</p>
    } @else {
      <p class="loading">Loading…</p>
    }
  `,
})
export class ClipPage {
  private readonly router = inject(Router);
  protected readonly draft = signal<Draft | null>(null);
  protected readonly error = signal('');
  protected saved: Item | null = null;

  constructor() {
    let page: unknown;
    try {
      page = JSON.parse(inject(ActivatedRoute).snapshot.fragment ?? '');
    } catch {
      this.error.set('Use the bookmark button on a product page. You can find it in the settings.');
      return;
    }
    inject(Items)
      .readPage(page)
      .subscribe({
        next: (draft) => this.draft.set(draft),
        error: (error) => this.error.set(errorMessage(error)),
      });
  }

  protected leave() {
    this.router.navigateByUrl(this.saved ? `/items/${this.saved.id}` : '/', { replaceUrl: true });
  }
}
