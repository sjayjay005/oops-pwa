# Instructions

- Following Playwright test failed.
- Explain why, be concise, respect Playwright best practices.
- Provide a snippet of code with the fix, if possible.

# Test info

- Name: smoke.e2e.ts >> a signed-out visitor is sent to sign-in from a members-only screen
- Location: e2e/smoke.e2e.ts:14:1

# Error details

```
Error: expect(page).toHaveURL(expected) failed

Expected pattern: /\/signin$/
Received string:  "http://localhost:4300/home"
Timeout: 5000ms

Call log:
  - Expect "toHaveURL" with timeout 5000ms
    14 × locator resolved to <html lang="en" data-mode="dark" data-theme="zebra">…</html>
       - unexpected value "http://localhost:4300/home"

```

```yaml
- main:
  - paragraph: Signed in as unknown
  - heading "Start a team" [level=1]
  - paragraph: You're not on a team yet. Start one and you'll be its admin, with the six fines ready to go.
  - text: Team name
  - textbox "Team name" [required]:
    - /placeholder: The Thursday Lot
  - text: Your name
  - textbox "Your name" [required]:
    - /placeholder: What your mates call you
  - button "Start the team" [disabled]
  - paragraph: If your team already exists, ask whoever runs it to add this number instead.
```

# Test source

```ts
  1  | import { expect, test } from './signed-out';
  2  | 
  3  | test('the landing page states the rule and leads to sign-in', async ({ page }) => {
  4  |   await page.goto('/');
  5  | 
  6  |   await expect(page.getByRole('heading', { level: 1, name: 'Oops' })).toBeVisible();
  7  |   await expect(page.getByText('it only counts once two other people agree')).toBeVisible();
  8  | 
  9  |   await page.getByRole('link', { name: 'Get started' }).click();
  10 | 
  11 |   await expect(page).toHaveURL(/\/signin$/);
  12 | });
  13 | 
  14 | test('a signed-out visitor is sent to sign-in from a members-only screen', async ({ page }) => {
  15 |   await page.goto('/home');
  16 | 
> 17 |   await expect(page).toHaveURL(/\/signin$/);
     |                      ^ Error: expect(page).toHaveURL(expected) failed
  18 | });
  19 | 
  20 | test('the privacy page is readable without signing in', async ({ page }) => {
  21 |   await page.goto('/privacy');
  22 | 
  23 |   await expect(page).toHaveURL(/\/privacy$/);
  24 |   await expect(page.getByRole('heading', { level: 1, name: 'Privacy' })).toBeVisible();
  25 | });
  26 | 
  27 | test('the app declares itself installable as Oops', async ({ page, request }) => {
  28 |   await page.goto('/');
  29 | 
  30 |   const manifestHref = await page.locator('link[rel="manifest"]').getAttribute('href');
  31 |   expect(manifestHref).not.toBeNull();
  32 | 
  33 |   const manifest = await request.get(`/${manifestHref ?? ''}`);
  34 |   expect(manifest.ok()).toBe(true);
  35 |   expect(await manifest.json()).toMatchObject({ name: 'Oops', display: 'standalone' });
  36 | });
  37 | 
```