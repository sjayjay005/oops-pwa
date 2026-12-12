import { test as base, expect } from '@playwright/test';

const BACKEND = /supabase\.co/;

export const test = base.extend({
  page: async ({ page }, use) => {
    await page.route(BACKEND, (route) => route.abort());
    await use(page);
  },
});

export { expect };
