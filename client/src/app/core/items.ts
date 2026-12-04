import { HttpClient, httpResource } from '@angular/common/http';
import { Injectable, inject, signal } from '@angular/core';
import { tap } from 'rxjs';
import { lastValue } from './http';

/** Prices are in Rappen/cents. */
export interface Item {
  id: number;
  url: string;
  title: string;
  shop: string;
  imagePath: string | null;
  currency: string;
  currentPrice: number | null;
  firstPrice: number | null;
  targetPrice: number | null;
  /** 1 = there's an unread alert, and the price is still that low. */
  dropped: 0 | 1;
  note: string | null;
  status: 'ok' | 'out_of_stock' | 'check_failed';
  lastCheckedAt: string | null;
  createdAt: string;
}

/** One entry of the price history. Failed checks have no price. */
export interface PriceCheck {
  price: number | null;
  currency: string | null;
  status: Item['status'] | 'manual';
  error: string | null;
  checkedAt: string;
}

export const STATUS_TEXT: Record<Item['status'], string> = {
  ok: '',
  out_of_stock: 'Out of stock',
  check_failed: "Couldn't check price",
};

/** What to show in the form. */
export interface Draft {
  draft: Partial<Item> & { inStock?: boolean | null };
  /** Problems by field name. */
  fields?: Record<string, string>;
  message?: string;
}

/** In percent since the item was added. 0 = no change, or nothing to compare. */
export function priceChange({ currentPrice, firstPrice }: Item): number {
  if (currentPrice === null || !firstPrice) return 0;
  return Math.round((currentPrice / firstPrice - 1) * 100);
}

/** These items get the yellow label. */
export const isCheaper = (item: Item) => !!item.dropped || priceChange(item) < 0;

export type Sort = 'newest' | 'price' | 'drop';

@Injectable({ providedIn: 'root' })
export class Items {
  private readonly http = inject(HttpClient);

  /** Kept while the app is open, so going back to the list shows it right away. */
  readonly list = httpResource<Item[]>(() => '/api/items');
  readonly all = lastValue(this.list);

  readonly search = signal('');
  readonly sort = signal<Sort>('newest');

  save(id: number | undefined, form: Record<string, unknown>) {
    const request = id
      ? this.http.put<Item>(`/api/items/${id}`, form)
      : this.http.post<Item>('/api/items', form);
    return request.pipe(tap(() => this.list.reload()));
  }

  /** Adds the item if the page has all details. Otherwise returns a draft to complete. */
  addFromLink(url: string) {
    return this.http
      .post<{ item: Item } | Draft>('/api/items/from-link', { url })
      .pipe(tap((result) => 'item' in result && this.list.reload()));
  }

  /** Reads what the bookmark button found on a page. Nothing is saved yet. */
  readPage(page: unknown) {
    return this.http.post<Draft>('/api/items/from-page', page);
  }

  checkPrice(id: number) {
    return this.http.post<Item>(`/api/items/${id}/check`, null).pipe(tap(() => this.list.reload()));
  }

  checkAllPrices() {
    return this.http.post('/api/checks', null);
  }

  uploadImage(file: File) {
    return this.http.post<{ imagePath: string }>('/api/images', file);
  }

  remove(id: number) {
    return this.http.delete(`/api/items/${id}`).pipe(
      tap(() => {
        if (this.list.hasValue()) this.list.update((all) => all?.filter((item) => item.id !== id));
      }),
    );
  }
}
