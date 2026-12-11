import { inject } from '@angular/core';
import { CanActivateFn, Router } from '@angular/router';
import { SupabaseService } from './supabase.service';

/**
 * Keeps an already-signed-in person off the sign-in screen. Without this the
 * app asks for a PIN on every visit even though the session was restored from
 * storage, because the empty path renders sign-in unconditionally.
 */
export const guestGuard: CanActivateFn = async () => {
  const supabase = inject(SupabaseService);
  const router = inject(Router);
  const session = await supabase.session();
  return session ? router.createUrlTree(['/home']) : true;
};
