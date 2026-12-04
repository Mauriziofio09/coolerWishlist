import { HttpErrorResponse } from '@angular/common/http';
import { Component, inject, input, signal } from '@angular/core';
import { Router } from '@angular/router';
import { Auth } from '../core/auth';
import { errorMessage } from '../core/http';

@Component({
  selector: 'app-login',
  template: `
    <form (submit)="submit($event, password.value)">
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
  `,
  styles: `
    :host {
      display: grid;
      place-items: center;
      min-height: 100dvh;
      padding: var(--gutter);
    }

    form {
      display: grid;
      width: 100%;
      max-width: 320px;
    }

    h1 {
      margin-bottom: 28px;
    }

    label {
      margin-bottom: 6px;
      color: var(--text-muted);
      font-size: 0.9rem;
    }

    .error {
      margin: 8px 0 16px;
      font-size: 0.9rem;

      &:empty {
        margin-bottom: 8px;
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
