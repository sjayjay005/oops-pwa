import { Routes } from '@angular/router';
import { authGuard } from './core/auth.guard';
import { guestGuard } from './core/guest.guard';

export const routes: Routes = [
  // Public. guestGuard sends anyone already signed in straight to Home, so a
  // returning member never lands on the pitch.
  {
    path: '',
    canActivate: [guestGuard],
    loadComponent: () => import('./landing/landing').then((m) => m.Landing),
  },
  {
    path: 'signin',
    canActivate: [guestGuard],
    loadComponent: () => import('./sign-in/sign-in').then((m) => m.SignIn),
  },
  {
    path: 'home',
    canActivate: [authGuard],
    loadComponent: () => import('./main/main').then((m) => m.Main),
  },
  {
    path: 'feed',
    canActivate: [authGuard],
    loadComponent: () => import('./fines/feed').then((m) => m.Feed),
  },
  {
    path: 'issue',
    canActivate: [authGuard],
    loadComponent: () => import('./fines/issue').then((m) => m.Issue),
  },
  {
    path: 'fine/:id',
    canActivate: [authGuard],
    loadComponent: () => import('./fines/fine-detail').then((m) => m.FineDetail),
  },
  {
    path: 'team',
    canActivate: [authGuard],
    loadComponent: () => import('./fines/team').then((m) => m.TeamScreen),
  },
  {
    path: 'tab',
    canActivate: [authGuard],
    loadComponent: () => import('./fines/tab').then((m) => m.TabScreen),
  },
  {
    path: 'disputes',
    canActivate: [authGuard],
    loadComponent: () => import('./fines/disputes').then((m) => m.Disputes),
  },
  {
    path: 'themes',
    canActivate: [authGuard],
    loadComponent: () => import('./fines/themes').then((m) => m.Themes),
  },
  {
    path: 'profile',
    canActivate: [authGuard],
    loadComponent: () => import('./profile/profile').then((m) => m.Profile),
  },
  {
    path: 'stats',
    canActivate: [authGuard],
    loadComponent: () => import('./fines/stats').then((m) => m.Stats),
  },
  {
    path: 'pay',
    canActivate: [authGuard],
    loadComponent: () => import('./fines/pay').then((m) => m.Pay),
  },
  {
    path: 'ledger',
    canActivate: [authGuard],
    loadComponent: () => import('./fines/ledger').then((m) => m.Ledger),
  },
  // Public: a person has to be able to read this before signing up.
  {
    path: 'join/:code',
    loadComponent: () => import('./join/join').then((m) => m.Join),
  },
  {
    path: 'join',
    loadComponent: () => import('./join/join').then((m) => m.Join),
  },
  {
    path: 'privacy',
    loadComponent: () => import('./legal/privacy').then((m) => m.Privacy),
  },
  {
    path: 'rulebook',
    canActivate: [authGuard],
    loadComponent: () => import('./legal/rulebook').then((m) => m.Rulebook),
  },
  { path: '**', redirectTo: '' },
];
