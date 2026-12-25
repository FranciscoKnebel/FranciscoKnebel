import { expect, test } from '@playwright/test';
import { readFileSync } from 'node:fs';

test('privacy pages pair cleanly across languages and stay consistent with sitemap', async ({
  page,
}) => {
  await page.route(/^https:/, (route) => route.abort());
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
    await page.goto(
      '/?utm_source=LinkedIn&utm_medium=social&utm_campaign=private@example.org&email=x#research',
    );
    await page.locator('#language-notice a').click();
    await expect(page).toHaveURL(/\/pt\/\?utm_source=linkedin&utm_medium=social#research$/);
    await expect(page.locator('#language-notice')).toBeHidden();
  });
});
