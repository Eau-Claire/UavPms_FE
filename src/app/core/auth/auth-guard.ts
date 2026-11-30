import { inject } from '@angular/core';
import { CanActivateFn, Router } from '@angular/router';
import { catchError, map, of } from 'rxjs';
import { Auth } from './auth';

export const authGuard: CanActivateFn = (_route, state) => {
  const auth = inject(Auth);
  const router = inject(Router);
  if (auth.isAuthenticated()) return true;
  if (auth.canSilentRefresh?.()) {
    return auth.refresh().pipe(
      map(() => true),
      catchError(() => of(router.createUrlTree(['/login'], { queryParams: { returnUrl: state.url } }))),
    );
  }
  return router.createUrlTree(['/login'], { queryParams: { returnUrl: state.url } });
};
