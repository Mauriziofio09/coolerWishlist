import { HttpErrorResponse } from '@angular/common/http';
import { Component, inject, input, signal } from '@angular/core';
import { Router } from '@angular/router';
import { ItemImage } from '../components/item-image';
import { Auth } from '../core/auth';
import { errorMessage } from '../core/http';

@Component({
  selector: 'app-login',
  imports: [ItemImage],
  template: `
    <div class="shelf">
      <div class="bay"><app-item-image [path]="null" /></div>
      <div class="rail">
        <form class="label" (submit)="submit($event, password.value)">
          <h1>Wishlist</h1>
          <label for="password">Password</label>
          <input
            #password
            id="password"
            type="password"
            autocomplete="current-password"
            required
            autofocus
            [attr.aria-invalid]="!!error()"
            aria-describedby="login-error"
          />
          <p id="login-error" class="error" role="alert">{{ error() }}</p>
          <button [disabled]="busy()">Log in</button>
        </form>
      </div>
    </div>
  `,
  styles: `
    :host {
      display: grid;
      align-content: center;
      min-height: 100dvh;
      padding: var(--gutter);
    }

    .rail {
      padding-bottom: var(--space-6);
    }

    app-item-image {
      width: 180px;
    }

    form {
      gap: 0;
      width: min(100%, 380px);
      margin: auto;
      padding: var(--space-5);
    }

    h1 {
      margin-bottom: var(--space-5);
      font-size: var(--text-price);
      line-height: 0.85;
    }

    label {
      margin-bottom: var(--space-1);
    }

    .error {
      margin: var(--space-2) 0 var(--space-4);
      font-size: var(--text-s);

      &:empty {
        margin-bottom: var(--space-2);
      }
    }
  `,
})
export class LoginPage {
  private readonly auth = inject(Auth);
  private readonly router = inject(Router);

  /** Filled from the query string. */
  readonly returnUrl = input<string>();
  protected readonly busy = signal(false);
  protected readonly error = signal('');

  protected submit(event: Event, password: string) {
    event.preventDefault();
    this.busy.set(true);
    this.error.set('');
    this.auth.login(password).subscribe({
      next: () => this.router.navigateByUrl(this.returnUrl() || '/'),
      error: (error: HttpErrorResponse) => {
        this.busy.set(false);
        this.error.set(errorMessage(error));
      },
    });
  }
}
