import { Routes } from '@angular/router';

export const routes: Routes = [
  { path: '', loadComponent: () => import('./welcome/welcome').then((m) => m.Welcome) },
  { path: '**', redirectTo: '' },
];
