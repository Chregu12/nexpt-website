import { inject } from '@angular/core';
import { CanActivateFn, Router } from '@angular/router';
import { Auth } from './auth.service';

export const authGuard: CanActivateFn = async () => {
  // inject() nur vor dem ersten await, danach gibt es keinen Injection-Kontext mehr.
  const auth = inject(Auth);
  const router = inject(Router);
  await auth.init();
  return auth.user() ? true : router.createUrlTree(['/login']);
};
