import { expect, test } from '@playwright/test';
import { readFileSync } from 'node:fs';
import { publications } from '../src/lib/publications';

test('home highlights the most cited work and keeps both UFRGS theses accessible', async ({
  page,
}) => {
  await page.goto('/pt/');
  const expected = publications
    .toSorted((a, b) => (b.citations ?? 0) - (a.citations ?? 0))
    .slice(0, 3);
  await expect(page.locator('#publications h3')).toHaveText(expected.map((pub) => pub.title));
  await expect(page.locator('#research li a[href^="https://lume.ufrgs.br/"]')).toHaveCount(2);
  await page.getByRole('link', { name: 'Todas as publicações' }).click();
  await expect(page).toHaveURL(/\/pt\/publications\/$/);
  await page.locator('nav a[hreflang=en]').click();
  await expect(page).toHaveURL(/\/publications\/$/);
  await page.locator('#sections a[href="/#research"]').click();
  await expect(page).toHaveURL(/\/#research$/);
});

test('filters compose, accept unaccented terms and reset the result count', async ({ page }) => {
  await page.goto('/pt/publications/');
  const hits = page.locator('.publication:visible');
  const search = page.getByRole('searchbox');
  await search.fill('avaliacao');
  await expect(hits).toHaveCount(1);
  await expect(hits.first()).toContainText('Avaliação');
  await page.locator('[name=year]').selectOption('2024');
  await expect(page.locator('#empty')).toBeVisible();
  await expect(page.locator('#results')).toHaveText('0');
  await page.getByRole('button', { name: 'Limpar filtros' }).click();
  await expect(search).toBeFocused();
  await expect(hits).toHaveCount(publications.length);
  await page.locator('[name=kind]').selectOption('Preprint');
  await expect(hits.first()).toContainText('arXiv');
  await hits.first().locator('summary').click();
  await expect(hits.first().locator('pre')).toContainText('@misc');
  await expect(hits.first().locator('pre')).not.toContainText('school =');
});

test('bibliography and structured metadata correspond to the same complete catalog', async ({
  page,
}) => {
  await page.goto('/publications/');
  const bib = readFileSync('dist/publications.bib', 'utf8');
  const displayed = await page.locator('.publication pre').allTextContents();
  expect(displayed).toHaveLength(publications.length);
  expect(bib.trim()).toBe(displayed.join('\n\n'));
  const [file] = await Promise.all([
    page.waitForEvent('download'),
    page.locator('a[download]').click(),
  ]);
  expect(readFileSync(await file.path(), 'utf8')).toBe(bib);
  const ld = JSON.parse((await page.locator('script[type="application/ld+json"]').textContent())!);
  const list = ld['@graph'].find((n: { '@type': string }) => n['@type'] === 'ItemList');
  expect(list['@type']).toBe('ItemList');
  expect(list.itemListElement).toHaveLength(publications.length);
  for (const [index, p] of publications.entries()) {
    expect(list.itemListElement[index].item).toMatchObject({
      name: p.title,
      '@type': p.type.endsWith('Thesis') ? 'Thesis' : 'ScholarlyArticle',
      url: p.url,
    });
  }
});

test('all citations and the download are available without scripting', async ({ browser }) => {
  const context = await browser.newContext({ javaScriptEnabled: false });
  const page = await context.newPage();
  await page.goto('/pt/publications/');
  await expect(page.locator('#filters')).toBeHidden();
  await expect(page.locator('.publication:visible')).toHaveCount(publications.length);
  await expect(page.locator('a[download]')).toBeVisible();
  await page.locator('.publication summary').first().press('Enter');
  await expect(page.locator('pre').first()).toBeVisible();
  await context.close();
});
