import { HttpErrorResponse } from '@angular/common/http';
import { Component, inject, signal } from '@angular/core';
import { Router } from '@angular/router';
import { Auth, errorMessage } from '../core/auth';

@Component({
  selector: 'app-list',
  template: `
    <header>
      <h1>Wishlist</h1>
      <button class="plain" (click)="logout()">Log out</button>
    </header>
    <main>
      @if (error()) {
        <p class="error" role="alert">{{ error() }}</p>
      }
      <p class="empty">Your wishlist is empty.</p>
    </main>
  `,
  styles: `
    :host {
      display: block;
      max-width: 1200px;
      margin: 0 auto;
      padding: calc(16px + env(safe-area-inset-top)) var(--gutter)
        calc(32px + env(safe-area-inset-bottom));
    }

    header {
      display: flex;
      align-items: center;
      justify-content: space-between;
    }

    .empty {
      padding: 25vh 0;
      color: var(--text-muted);
      text-align: center;
    }
  `,
})
export class ListPage {
  private readonly auth = inject(Auth);
  private readonly router = inject(Router);
  protected readonly error = signal('');

  protected logout() {
    this.auth.logout().subscribe({
      next: () => this.router.navigateByUrl('/login'),
      error: (error: HttpErrorResponse) => this.error.set(errorMessage(error)),
    });
  }
}
