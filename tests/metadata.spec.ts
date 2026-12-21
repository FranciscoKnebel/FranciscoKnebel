import { expect, test } from '@playwright/test';
import { readFileSync } from 'node:fs';
import sharp from 'sharp';
import { jsonLd } from '../src/lib/structured-data';
import { alternateLinks, localePaths, ogCardPath } from '../src/lib/routes';

test('sharing assets, icons and metadata use the active language and per-page cards', async ({
  page,
}) => {
  await page.route(/^https:/, (route) => route.abort());
  const base = 'https://franciscoknebel.com';
  const sitemap = readFileSync('dist/sitemap.xml', 'utf8');
  expect(readFileSync('dist/sitemap-index.xml', 'utf8')).toContain(base + '/sitemap.xml');
  expect(readFileSync('dist/robots.txt', 'utf8')).toContain(base + '/sitemap.xml');

  const cases: Array<[string, string, 'en' | 'pt']> = [
    ['/', '/og-image.png', 'en'],
    ['/pt/', '/og-image.pt.png', 'pt'],
    ['/projects/', '/og/projects.png', 'en'],
    ['/pt/projects/', '/og/projects.pt.png', 'pt'],
    ['/projects/jems3/', '/og/projects-jems3.png', 'en'],
    ['/pt/projects/jems3/', '/og/projects-jems3.pt.png', 'pt'],
    ['/publications/', '/og/publications.png', 'en'],
    ['/pt/publications/', '/og/publications.pt.png', 'pt'],
    ['/cv/', '/og/cv.png', 'en'],
    ['/pt/cv/', '/og/cv.pt.png', 'pt'],
    ['/privacy/', '/og/privacy.png', 'en'],
    ['/pt/privacidade/', '/og/privacy.pt.png', 'pt'],
  ];

  for (const [route, image, lang] of cases) {
    expect(ogCardPath(route, lang)).toBe(image);
    await page.goto(route);
    await expect(page.locator('link[rel="canonical"]')).toHaveAttribute('href', base + route);
    await expect(page.locator('link[rel="alternate"][hreflang="en"]')).toHaveCount(1);
    await expect(page.locator('link[rel="alternate"][hreflang="pt-BR"]')).toHaveCount(1);
    await expect(page.locator('link[rel="alternate"][hreflang="x-default"]')).toHaveCount(1);
    await expect(page.locator('meta[property="og:image"]')).toHaveAttribute(
      'content',
      base + image,
    );
    await expect(page.locator('meta[name="twitter:image"]')).toHaveAttribute(
      'content',
      base + image,
    );
    expect(sitemap).toContain('<loc>' + base + route + '</loc>');
    expect(sitemap).toContain('hreflang="pt-BR"');
    expect(sitemap).toContain('hreflang="x-default"');
    expect(await sharp('dist' + image).metadata()).toMatchObject({
      format: 'png',
      width: 1200,
      height: 630,
    });
  }

  await page.goto('/');
  const person = JSON.parse(
    (await page.locator('script[type="application/ld+json"]').textContent())!,
  );
  expect(person['@type']).toEqual('Person');
  expect(person.sameAs).toContain('https://github.com/FranciscoKnebel');

  for (const [file, size] of [
    ['favicon-32.png', 32],
    ['favicon-96.png', 96],
    ['apple-touch-icon.png', 180],
    ['icon-192.png', 192],
    ['icon-512.png', 512],
  ] as const) {
    expect(await sharp('dist/' + file).metadata()).toMatchObject({
      width: size,
      height: size,
    });
  }

  const ico = readFileSync('dist/favicon.ico');
  expect(ico.readUInt16LE(0)).toBe(0);
  expect(ico.readUInt16LE(2)).toBe(1);
  expect(ico.readUInt16LE(4)).toBe(1);
});

test('404 offers bilingual recovery links and stays out of the index', async ({ page }) => {
  await page.route(/^https:/, (route) => route.abort());
  await page.goto('/404.html');
  await expect(page).toHaveTitle('Page not found | Francisco Knebel');
  for (const href of ['/', '/pt/', '/projects/', '/pt/projects/', '/publications/', '/cv/']) {
    await expect(page.locator(`main a[href="${href}"]`)).toBeVisible();
  }
  await expect(page.locator('meta[name="robots"]')).toHaveAttribute('content', 'noindex');
  await expect(page.locator('link[rel="canonical"], link[rel="alternate"]')).toHaveCount(0);
  expect(readFileSync('dist/sitemap.xml', 'utf8')).not.toContain('/404');
});

test('locale pairs share the same path, emit pt-BR/x-default alternates and escape JSON-LD', () => {
  for (const route of ['/projects/demo', '/pt/projects/demo/']) {
    expect(localePaths(route)).toEqual({ en: '/projects/demo/', pt: '/pt/projects/demo/' });
  }
  expect(alternateLinks('/privacy/', new URL('https://franciscoknebel.com'))).toEqual([
    { hreflang: 'en', href: 'https://franciscoknebel.com/privacy/' },
    { hreflang: 'pt-BR', href: 'https://franciscoknebel.com/pt/privacidade/' },
    { hreflang: 'x-default', href: 'https://franciscoknebel.com/privacy/' },
  ]);
  const node = { name: '</script><div>Research & teaching</div>' };
  expect(jsonLd(node)).not.toContain('<');
  expect(JSON.parse(jsonLd(node))).toEqual(node);
});
