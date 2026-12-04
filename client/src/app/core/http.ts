import { HttpErrorResponse, HttpInterceptorFn, HttpResourceRef } from '@angular/common/http';
import { Signal, inject, linkedSignal } from '@angular/core';
import { Router } from '@angular/router';
import { tap } from 'rxjs';

/** The server's own message for expected errors, a generic one for everything else. */
export function errorMessage(error: unknown): string {
  // Status 0 means offline. Its message comes from the browser, not from the server.
  const expected = error instanceof HttpErrorResponse && error.status >= 400 && error.status < 500;
  return (expected && error.error?.message) || "Couldn't reach the server. Try again.";
}

/** The last loaded value. Stays when a refresh fails, e.g. because the phone is offline. */
export function lastValue<T>(resource: HttpResourceRef<T | undefined>): Signal<T | undefined> {
  return linkedSignal<T | undefined, T | undefined>({
    source: () => (resource.hasValue() ? resource.value() : undefined),
    computation: (value, previous) => value ?? previous?.value,
  });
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
