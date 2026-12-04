import { HttpClient, HttpErrorResponse } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { CanActivateFn, Router } from '@angular/router';
import { catchError, map, of } from 'rxjs';

@Injectable({ providedIn: 'root' })
export class Auth {
  private readonly http = inject(HttpClient);

  readonly login = (password: string) => this.http.post('/api/login', { password });
  readonly logout = () => this.http.post('/api/logout', null);
  readonly session = () => this.http.get('/api/session');
}

export const requireLogin: CanActivateFn = (_route, state) => {
  const router = inject(Router);
  return inject(Auth)
    .session()
    .pipe(
      map(() => true),
      catchError((error: HttpErrorResponse) =>
        // Only a missing session leads to the login page, not a server that's unreachable.
        of(
          error.status !== 401 ||
            router.createUrlTree(['/login'], { queryParams: { returnUrl: state.url } }),
        ),
      ),
    );
};

/** The server's own message for expected errors, a generic one for everything else. */
export function errorMessage(error: HttpErrorResponse): string {
  return (error.status < 500 && error.error?.message) || "Couldn't reach the server. Try again.";
}
