import { expect, test } from '@playwright/test';
import { readFileSync } from 'node:fs';
import sharp from 'sharp';
import { jsonLd } from '../src/lib/structured-data';
import { localePaths } from '../src/lib/i18n';

test('sharing assets and metadata use the active language and current identity', async ({
  page,
}) => {
  await page.route('https://**', (route) => route.abort());
  const base = 'https://franciscoknebel.com';
  const sitemap = readFileSync('dist/sitemap-0.xml', 'utf8');
  expect(readFileSync('dist/robots.txt', 'utf8')).toContain(base + '/sitemap-index.xml');
  for (const [route, image] of [
    ['/', '/og-image.png'],
    ['/pt/', '/og-image.pt.png'],
  ]) {
    await page.goto(route);
    await expect(page.locator('link[rel="canonical"]')).toHaveAttribute('href', base + route);
    await expect(page.locator('meta[property="og:image"]')).toHaveAttribute(
      'content',
      base + image,
    );
    await expect(page.locator('meta[name="twitter:image"]')).toHaveAttribute(
      'content',
      base + image,
    );
    const person = JSON.parse(
      (await page.locator('script[type="application/ld+json"]').textContent())!,
    );
    expect(person['@type']).toEqual('Person');
    expect(person.sameAs).toContain('https://github.com/FranciscoKnebel');
    expect(sitemap).toContain('href="' + base + route + '"');
    expect(await sharp('dist' + image).metadata()).toMatchObject({
      format: 'png',
      width: 1200,
      height: 630,
    });
  }
  for (const size of [192, 512]) {
    expect(await sharp(`dist/icon-${size}.png`).metadata()).toMatchObject({
      width: size,
      height: size,
    });
  }
});

test('404 offers both home pages and stays out of the index', async ({ page }) => {
  await page.route('https://**', (route) => route.abort());
  await page.goto('/404.html');
  await expect(page).toHaveTitle('Page not found | Francisco Knebel');
  await expect(page.locator('main a[href="/pt/"]')).toBeVisible();
  await expect(page.locator('main a[href="/"]')).toBeVisible();
  await expect(page.locator('meta[name="robots"]')).toHaveAttribute('content', 'noindex');
  await expect(page.locator('link[rel="canonical"], link[rel="alternate"]')).toHaveCount(0);
  expect(readFileSync('dist/sitemap-0.xml', 'utf8')).not.toContain('/404');
});

test('locale pairs share the same path and JSON-LD keeps text inside the script', () => {
  for (const route of ['/projects/demo', '/pt/projects/demo/']) {
    expect(localePaths(route)).toEqual({ en: '/projects/demo/', pt: '/pt/projects/demo/' });
  }
  const node = { name: '</script><div>Research & teaching</div>' };
  expect(jsonLd(node)).not.toContain('<');
  expect(JSON.parse(jsonLd(node))).toEqual(node);
});
