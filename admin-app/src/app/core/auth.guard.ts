import { inject } from '@angular/core';
import { CanActivateFn, Router } from '@angular/router';
import { Auth } from './auth.service';

export const authGuard: CanActivateFn = async () => {
  const auth = inject(Auth);
  await auth.init();
  return auth.user() ? true : inject(Router).createUrlTree(['/login']);
};
