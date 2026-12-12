import { expect, test } from './signed-out';

test('the landing page states the rule and leads to sign-in', async ({ page }) => {
  await page.goto('/');

  await expect(page.getByRole('heading', { level: 1, name: 'Oops' })).toBeVisible();
  await expect(page.getByText('it only counts once two other people agree')).toBeVisible();

  await page.getByRole('link', { name: 'Get started' }).click();

  await expect(page).toHaveURL(/\/signin$/);
});

test('a signed-out visitor is sent to sign-in from a members-only screen', async ({ page }) => {
  await page.goto('/home');

  await expect(page).toHaveURL(/\/signin$/);
});

test('the privacy page is readable without signing in', async ({ page }) => {
  await page.goto('/privacy');

  await expect(page).toHaveURL(/\/privacy$/);
  await expect(page.getByRole('heading', { level: 1, name: 'Privacy' })).toBeVisible();
});

test('the app declares itself installable as Oops', async ({ page, request }) => {
  await page.goto('/');

  const manifestHref = await page.locator('link[rel="manifest"]').getAttribute('href');
  expect(manifestHref).not.toBeNull();

  const manifest = await request.get(`/${manifestHref ?? ''}`);
  expect(manifest.ok()).toBe(true);
  expect(await manifest.json()).toMatchObject({ name: 'Oops', display: 'standalone' });
});
