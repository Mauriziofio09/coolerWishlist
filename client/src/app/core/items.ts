import { HttpClient, httpResource } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { tap } from 'rxjs';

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
  note: string | null;
  status: 'ok' | 'out_of_stock' | 'check_failed';
  lastCheckedAt: string | null;
  createdAt: string;
}

@Injectable({ providedIn: 'root' })
export class Items {
  private readonly http = inject(HttpClient);

  /** Kept while the app is open, so going back to the list shows it right away. */
  readonly list = httpResource<Item[]>(() => '/api/items');

  save(id: number | undefined, form: Record<string, unknown>) {
    const request = id
      ? this.http.put<Item>(`/api/items/${id}`, form)
      : this.http.post<Item>('/api/items', form);
    return request.pipe(tap(() => this.list.reload()));
  }

  remove(id: number) {
    return this.http.delete(`/api/items/${id}`).pipe(
      tap(() => {
        if (this.list.hasValue()) this.list.update((all) => all?.filter((item) => item.id !== id));
      }),
    );
  }
}
