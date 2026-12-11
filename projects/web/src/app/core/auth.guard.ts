import { inject } from '@angular/core';
import { CanActivateFn, Router } from '@angular/router';
import { SupabaseService } from './supabase.service';

/** Keeps Home behind a session. Supabase restores it from storage on reload. */
export const authGuard: CanActivateFn = async () => {
  const supabase = inject(SupabaseService);
  const router = inject(Router);
  const session = await supabase.session();
  return session ? true : router.createUrlTree(['/signin']);
};
