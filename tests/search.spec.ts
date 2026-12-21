import AxeBuilder from '@axe-core/playwright';
import { expect, test } from '@playwright/test';
import { readFileSync } from 'node:fs';

test('search indexes only content pages and loads lazily', async ({ page }) => {
  const files: string[] = [];
  page.on('request', (req) => files.push(req.url()));
  const index = JSON.parse(readFileSync('dist/pagefind/pagefind-entry.json', 'utf8'));
  expect(Object.keys(index.languages).sort()).toEqual(['en', 'pt']);
  expect(index.languages.en.page_count).toBe(index.languages.pt.page_count);
  expect(index.languages.pt.page_count).toBeGreaterThan(0);
  const sitemap = readFileSync('dist/sitemap.xml', 'utf8');
  expect(sitemap).not.toContain('/search/');
  expect(sitemap.match(/<loc>/g)).toHaveLength(index.languages.en.page_count * 2);
  await page.goto('/');
  await page.locator('footer a[href="/search/"]').click();
  await expect(page.locator('meta[name="robots"]')).toHaveAttribute('content', 'noindex');
  await expect(page.getByRole('searchbox')).toBeVisible();
  expect(files.filter((url) => url.includes('/pagefind/'))).toEqual([]);
});

for (const [home, query, clear, none] of [
  ['/pt/', 'gemeos', 'Limpar', 'Nenhum resultado encontrado.'],
  ['/', 'twins', 'Clear', 'No results found.'],
]) {
  test('search stays local and in the page language for ' + home, async ({ page }) => {
    await page.addInitScript(() => localStorage.setItem('analytics-consent', 'granted'));
    await page.setViewportSize({ width: 320, height: 770 });
    await page.route(/^https:/, (route) => route.abort());
    const requests: string[] = [];
    page.on('request', (req) => requests.push(req.url()));
    const path = home + 'search/';
    await page.goto(path);
    const input = page.getByRole('searchbox');
    const hits = page.locator('#search-results');
    await input.fill(query);
    await input.press('Enter');
    await expect(hits.locator('a[href="' + home + 'projects/digital-twins/"]')).toBeVisible();
    const paths = await hits
      .locator('a')
      .evaluateAll((links) => links.map((a) => a.getAttribute('href')!));
    expect(paths.every((path) => path.startsWith('/pt/') === (home === '/pt/'))).toBe(true);
    await expect(page).toHaveURL(path);
    await expect(hits.locator('mark').first()).toBeVisible();
    for (const colorScheme of ['light', 'dark'] as const) {
      await page.emulateMedia({ colorScheme });
      const { violations } = await new AxeBuilder({ page }).include('#search-results').analyze();
      expect(
        violations.map(({ id, nodes }) => [
          id,
          nodes.map(({ target, failureSummary }) => [target, failureSummary]),
        ]),
        colorScheme,
      ).toEqual([]);
    }
    expect(requests.filter((url) => url.startsWith('https:') || url.includes(query))).toEqual([]);
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(
      320,
    );
    if (home === '/pt/') {
      await input.fill('gêmeos');
      await expect(hits.locator('a[href="/pt/projects/digital-twins/"]')).toBeVisible();
    }
    await input.fill('zzzx987654321q');
    await expect(page.locator('main').getByRole('status')).toHaveText(none);
    await expect(hits.locator('li')).toHaveCount(0);
    await page.getByRole('button', { name: clear, exact: true }).click();
    await expect(input).toHaveValue('');
    await expect(input).toBeFocused();
    await expect(page.locator('main').getByRole('status')).toBeEmpty();
  });
}

test('clearing a running query prevents stale hits after the engine loads', async ({ page }) => {
  let release!: () => void;
  const blocked = new Promise<void>((resolve) => {
    release = resolve;
  });
  await page.route('**/pagefind/pagefind.js', async (route) => {
    await blocked;
    await route.continue();
  });
  await page.goto('/search/');
  const input = page.getByRole('searchbox');
  await input.fill('twins');
  await expect(page.locator('main').getByRole('status')).toHaveText('Searching...');
  await page.getByRole('button', { name: 'Clear', exact: true }).click();
  release();
  await input.fill('nginx');
  await expect(
    page.locator('#search-results a[href="/projects/nginx-reverseproxy/"]'),
  ).toBeVisible();
  await expect(page.locator('#search-results a[href="/projects/digital-twins/"]')).toHaveCount(0);
});

test('failed search still provides a path to publications', async ({ page }) => {
  await page.route('**/pagefind/pagefind.js', (route) => route.abort());
  await page.goto('/pt/search/');
  await page.getByRole('searchbox').fill('redes');
  await expect(page.locator('main').getByRole('status')).toContainText('indisponível');
  await page.locator('main a[href="/pt/publications/"]').click();
  await expect(page).toHaveURL('/pt/publications/');
});

test.describe('no client scripts', () => {
  test.use({ javaScriptEnabled: false });
  test('quick links are usable without a nonfunctional form', async ({ page }) => {
    await page.goto('/search/');
    await expect(page.getByRole('searchbox')).toHaveCount(0);
    await page.locator('main a[href="/projects/"]').click();
    await expect(page).toHaveURL('/projects/');
  });
});
