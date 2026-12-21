import { expect, test } from '@playwright/test';
import { readFileSync } from 'node:fs';

test('analytics is opt-in and can be revoked without reloading, including in other tabs', async ({
  page,
  context,
}) => {
  const requests: string[] = [];
  await context.route(/^https:/, (route) => {
    requests.push(route.request().url());
    return route.fulfill({ contentType: 'application/javascript', body: '' });
  });
  await page.goto('/');
  await page.locator('footer a[href="/privacy/"]').click();
  await page.locator('nav a[lang="pt"]').click();
  await expect(page).toHaveURL(/\/pt\/privacidade\/$/);
  await expect(page.locator('link[hreflang=en]')).toHaveAttribute(
    'href',
    'https://franciscoknebel.com/privacy/',
  );
  const sitemap = readFileSync('dist/sitemap.xml', 'utf8');
  expect(sitemap).toContain('href="https://franciscoknebel.com/pt/privacidade/"');
  expect(sitemap).not.toContain('/pt/privacy/');
  const choice = page.getByRole('button', { name: 'Google Analytics' });
  await expect(choice).toHaveAttribute('aria-pressed', 'false');
  expect(requests).toEqual([]);
  await choice.click();
  await expect.poll(() => requests.length).toBe(1);
  expect(requests[0]).toContain('https://www.googletagmanager.com/gtag/js?id=');
  const other = await context.newPage();
  await other.goto('/');
  await expect(other.locator('#ga-script')).toHaveCount(1);
  await choice.click();
  for (const tab of [page, other]) {
    await expect.poll(() => tab.evaluate(() => window['ga-disable-G-80D0XB0GGG'])).toBe(true);
  }
  await choice.click();
  await expect(page.locator('#ga-script')).toHaveCount(1);
  await choice.click();
  await page.reload();
  await expect(choice).toHaveAttribute('aria-pressed', 'false');
  await expect(page.locator('#ga-script')).toHaveCount(0);
  expect(requests).toHaveLength(2);
});

test('blocked storage keeps the current page usable and defaults to off after navigation', async ({
  page,
}) => {
  await page.route(/^https:/, (route) =>
    route.fulfill({ contentType: 'application/javascript', body: '' }),
  );
  await page.addInitScript(() => {
    Object.defineProperty(window, 'localStorage', {
      get() {
        throw new Error('Storage disabled');
      },
    });
  });
  await page.goto('/privacy/');
  const choice = page.locator('#analytics');
  await choice.click();
  await expect(choice).toHaveAttribute('aria-pressed', 'true');
  await expect(page.locator('#temporary-choice')).toBeVisible();
  await page.locator('nav a[lang="pt"]').click();
  await expect(choice).toHaveAttribute('aria-pressed', 'false');
  await expect(page.locator('#ga-script')).toHaveCount(0);
});

test.describe('Portuguese visitors', () => {
  test.use({ locale: 'pt-BR' });
  test('the suggestion never redirects and Escape dismisses it', async ({ page }) => {
    await page.goto('/');
    const notice = page.locator('#language-notice');
    await expect(notice).toBeVisible();
    expect(new URL(page.url()).pathname).toBe('/');
    await page.keyboard.press('Escape');
    await expect(notice).toBeHidden();
    await page.reload();
    await expect(notice).toBeHidden();
  });
  test('the suggested language preserves the section and UTM query params while stripping others', async ({
    page,
  }) => {
    await page.goto('/?utm_source=linkedin&utm_medium=social&email=private@example.org#research');
    await page.locator('#language-notice a').click();
    await expect(page).toHaveURL(/\/pt\/\?utm_source=linkedin&utm_medium=social#research$/);
    await expect(page.locator('#language-notice')).toBeHidden();
  });
});
