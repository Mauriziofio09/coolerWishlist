import { HttpClient, httpResource } from '@angular/common/http';
import { Injectable, computed, inject } from '@angular/core';
import { firstValueFrom, tap } from 'rxjs';
import { lastValue } from './http';
import { Items } from './items';

export interface Notification {
  id: number;
  itemId: number;
  title: string;
  imagePath: string | null;
  type: 'target' | 'drop';
  oldPrice: number | null;
  newPrice: number;
  currency: string;
  readAt: string | null;
  createdAt: string;
}

/** The list inside the app. */
@Injectable({ providedIn: 'root' })
export class Notifications {
  private readonly http = inject(HttpClient);
  private readonly items = inject(Items);

  readonly list = httpResource<Notification[]>(() => '/api/notifications');
  readonly all = lastValue(this.list);
  readonly unread = computed(() => (this.all() ?? []).filter((entry) => !entry.readAt));

  markRead(itemId?: number) {
    return this.http.post('/api/notifications/read', { itemId }).pipe(
      tap(() => {
        this.list.reload();
        this.items.list.reload();
      }),
    );
  }
}

/** Notifications from the system, on this device. */
@Injectable({ providedIn: 'root' })
export class Push {
  private readonly http = inject(HttpClient);

  readonly supported = 'serviceWorker' in navigator && 'PushManager' in window;

  private async subscription() {
    const { pushManager } = await navigator.serviceWorker.ready;
    return { pushManager, current: await pushManager.getSubscription() };
  }

  private register(subscription: PushSubscription) {
    return firstValueFrom(this.http.post('/api/push/subscriptions', subscription.toJSON()));
  }

  /** Also tells the server again, in case it has lost this device. */
  async isOn(): Promise<boolean> {
    const { current } = await this.subscription();
    if (current) await this.register(current);
    return !!current;
  }

  /** Returns false if notifications are blocked. */
  async turnOn(publicKey: string): Promise<boolean> {
    // Has to come first: iOS only asks directly after a tap.
    if ((await window.Notification.requestPermission()) !== 'granted') return false;
    const { pushManager, current } = await this.subscription();
    await current?.unsubscribe(); // it may belong to an old key
    const options = { userVisibleOnly: true, applicationServerKey: publicKey };
    await this.register(await pushManager.subscribe(options));
    return true;
  }

  async turnOff() {
    const { current } = await this.subscription();
    if (!current) return;
    const body = { endpoint: current.endpoint };
    await firstValueFrom(this.http.delete('/api/push/subscriptions', { body }));
    await current.unsubscribe();
  }

  test() {
    return firstValueFrom(this.http.post<{ devices: number }>('/api/push/test', null));
  }
}
