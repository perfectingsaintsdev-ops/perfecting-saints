import { inject } from '@angular/core';
import { CanActivateFn, Router } from '@angular/router';
import { AuthService, STAFF_ROLES } from './auth.service';

export const authGuard: CanActivateFn = (_route, state) => {
  const auth = inject(AuthService);
  const router = inject(Router);
  if (auth.user()?.mustChangePassword) return router.parseUrl('/app/change-password');
  if (auth.isLoggedIn()) return true;
  return router.createUrlTree(['/app/member-login'], { queryParams: { next: state.url } });
};

export const signedInGuard: CanActivateFn = () => {
  const auth = inject(AuthService);
  const router = inject(Router);
  return auth.isLoggedIn() ? true : router.parseUrl('/app/member-login');
};

export const guestGuard: CanActivateFn = () => {
  const auth = inject(AuthService);
  const router = inject(Router);
  if (!auth.isLoggedIn()) return true;
  return router.parseUrl(auth.homeFor());
};

export function roleGuard(roles: string[]): CanActivateFn {
  return () => {
    const auth = inject(AuthService);
    const router = inject(Router);
    const u = auth.user();
    if (!u) return router.createUrlTree(['/app/member-login'], { queryParams: { next: router.url } });
    if (u.mustChangePassword) return router.parseUrl('/app/change-password');
    if (roles.includes(u.role)) return true;
    return router.createUrlTree(['/state403']);
  };
}

export const staffGuard: CanActivateFn = roleGuard(STAFF_ROLES);
export const adminGuard: CanActivateFn = roleGuard(['pastor', 'admin', 'secretary']);
export const managerGuard: CanActivateFn = roleGuard(['pastor', 'admin']);
export const financeGuard: CanActivateFn = roleGuard(['pastor', 'admin', 'treasurer']);
export const careGuard: CanActivateFn = roleGuard(['pastor', 'admin', 'leader', 'secretary']);
