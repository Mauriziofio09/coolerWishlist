import { HttpErrorResponse, HttpInterceptorFn } from '@angular/common/http';
import { inject } from '@angular/core';
import { Router } from '@angular/router';
import { tap } from 'rxjs';

/** The server's own message for expected errors, a generic one for everything else. */
export function errorMessage(error: unknown): string {
  const response = error instanceof HttpErrorResponse && error.status < 500 ? error.error : null;
  return response?.message || "Couldn't reach the server. Try again.";
}

/** Goes to the login page when the session has ended. */
export const sessionInterceptor: HttpInterceptorFn = (req, next) => {
  const router = inject(Router);
  return next(req).pipe(
    tap({
      error: (error: HttpErrorResponse) => {
        // The login form and the route guard handle these themselves.
        if (error.status !== 401 || /^\/api\/(login|session)$/.test(req.url)) return;
        router.navigate(['/login'], { queryParams: { returnUrl: router.url } });
      },
    }),
  );
};
