import { Component, inject } from '@angular/core';
import { Router, RouterOutlet } from '@angular/router';

@Component({
  imports: [RouterOutlet],
  selector: 'app-root',
  template: '<router-outlet />',
})
export class App {
  constructor() {
    const router = inject(Router);
    if (!('serviceWorker' in navigator)) return;
    navigator.serviceWorker.register('/sw.js').catch(console.error);
    // Sent by the service worker when a notification is tapped.
    navigator.serviceWorker.addEventListener('message', ({ data }) => {
      router.navigateByUrl(data.url);
    });
  }
}
