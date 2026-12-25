import AxeBuilder from '@axe-core/playwright';
import { expect, test } from '@playwright/test';
import { globSync, readFileSync, statSync } from 'node:fs';

test.use({ locale: 'en-US' });

test('bundled fonts include only the Latin Geist variable WOFF2 subset', () => {
  const fonts = globSync('_astro/*.woff2', { cwd: 'dist' });
  expect(fonts).toHaveLength(1);
  expect(fonts[0]).toContain('geist-latin-wght-normal');
  const bytes = statSync(`dist/${fonts[0]}`).size;
  expect(bytes).toBeLessThanOrEqual(35 * 1024);

  const cssFiles = globSync('_astro/*.css', { cwd: 'dist' });
  expect(cssFiles.length).toBeGreaterThan(0);
  const css = cssFiles.map((file) => readFileSync(`dist/${file}`, 'utf8')).join('\n');
  expect(css).not.toMatch(/cyrillic|vietnamese|latin-ext/i);
});

const auditRoutes = [
  '/',
  '/pt/',
  '/projects/',
  '/projects/jems3/',
  '/publications/',
  '/cv/',
  '/privacy/',
  '/pt/privacidade/',
];

for (const width of [320, 768, 1366] as const) {
  test(`key routes pass axe-core without horizontal overflow at ${width}px`, async ({ page }) => {
    await page.route(/^https:/, (route) => route.abort());
    await page.setViewportSize({ width, height: 900 });

    for (const route of auditRoutes) {
      await page.goto(route);
      await page.evaluate(() => document.fonts.ready);
      const scrollWidth = await page.evaluate(() => document.documentElement.scrollWidth);
      expect(scrollWidth, `${route} at ${width}px`).toBeLessThanOrEqual(width);

      const { violations } = await new AxeBuilder({ page }).analyze();
      expect(
        violations.map(({ id, nodes }) => [id, nodes.map((node) => node.target)]),
        `${route} at ${width}px`,
      ).toEqual([]);
    }
  });
}

test('200% text zoom at 320px keeps layout free of horizontal scroll and controls usable', async ({
  page,
}) => {
  await page.route(/^https:/, (route) => route.abort());
  await page.setViewportSize({ width: 320, height: 900 });

  for (const route of ['/', '/pt/', '/publications/', '/cv/', '/privacy/']) {
    await page.goto(route);
    await page.addStyleTag({ content: 'html { font-size: 200% !important; }' });
    await page.evaluate(() => document.fonts.ready);
    const scrollWidth = await page.evaluate(() => document.documentElement.scrollWidth);
    expect(scrollWidth, `${route} at 200% text zoom`).toBeLessThanOrEqual(320);
    await expect(page.locator('#footer-email')).toBeVisible();
  }
});

test('200% text zoom at 320x568 keeps mobile menu focus inside viewport without horizontal scroll', async ({
  page,
}) => {
  await page.route(/^https:/, (route) => route.abort());
  await page.setViewportSize({ width: 320, height: 568 });
  await page.goto('/');
  await page.addStyleTag({ content: 'html { font-size: 200% !important; }' });
  await page.evaluate(() => document.fonts.ready);

  const menu = page.locator('#menu');
  await menu.click();
  const navLinks = page.locator('#sections a');
  const count = await navLinks.count();
  expect(count).toBeGreaterThanOrEqual(5);

  for (let i = 0; i < count; i++) {
    await page.keyboard.press('Tab');
    const box = await page.evaluate(() => {
      const el = document.activeElement as HTMLElement | null;
      if (!el) return null;
      const r = el.getBoundingClientRect();
      return { tag: el.tagName, text: el.textContent?.trim(), top: r.top, bottom: r.bottom };
    });
    expect(box, `focused nav item ${i}`).not.toBeNull();
    expect(box!.top, `${box!.text} top`).toBeGreaterThanOrEqual(-1);
    expect(box!.bottom, `${box!.text} bottom`).toBeLessThanOrEqual(569);
  }
});

test('language switcher links stay symmetrical across active locales', async ({ page }) => {
  await page.route(/^https:/, (route) => route.abort());
  await page.setViewportSize({ width: 1366, height: 900 });

  for (const route of ['/', '/pt/']) {
    await page.goto(route);
    await page.evaluate(() => document.fonts.ready);
    const enBox = await page.locator('nav .languages a[lang="en"]').boundingBox();
    const ptBox = await page.locator('nav .languages a[lang="pt"]').boundingBox();
    expect(enBox).not.toBeNull();
    expect(ptBox).not.toBeNull();
    expect(Math.abs(enBox!.width - ptBox!.width)).toBeLessThanOrEqual(1);
    expect(Math.abs(enBox!.height - ptBox!.height)).toBeLessThanOrEqual(1);
  }
});

const cwvRoutes = ['/', '/pt/', '/projects/', '/projects/jems3/', '/publications/', '/cv/'];

for (const viewport of [
  { name: 'desktop', width: 1366, height: 900, routes: cwvRoutes, fontMs: 0, jsMs: 0 },
  { name: 'mobile', width: 390, height: 844, routes: cwvRoutes, fontMs: 0, jsMs: 0 },
  { name: 'late font', width: 360, height: 800, routes: ['/'], fontMs: 320, jsMs: 0 },
  { name: 'late language notice', width: 320, height: 568, routes: ['/pt/'], fontMs: 0, jsMs: 170 },
  {
    name: 'late scripts and font',
    width: 390,
    height: 844,
    routes: ['/pt/cv/'],
    fontMs: 320,
    jsMs: 80,
  },
] as const) {
  test(`laboratory Core Web Vitals stay within CLS <= 0.05 and LCP <= 2500ms on ${viewport.name}`, async ({
    page,
  }) => {
    await page.route(/^https:/, (route) => route.abort());
    await page.setViewportSize({ width: viewport.width, height: viewport.height });
    let delayedFonts = 0;
    let delayedScripts = 0;
    if (viewport.fontMs || viewport.jsMs) {
      await page.route('**/_astro/**', async (route) => {
        const type = route.request().resourceType();
        const delay = type === 'font' ? viewport.fontMs : type === 'script' ? viewport.jsMs : 0;
        if (delay) {
          if (type === 'font') delayedFonts++;
          else delayedScripts++;
          await new Promise((resolve) => setTimeout(resolve, delay));
        }
        await route.continue();
      });
    }
    await page.addInitScript(() => {
      const state = { lcp: 0, cls: 0, shifts: [] as Array<{ value: number; nodes: string[] }> };
      (window as unknown as { __cwv?: typeof state }).__cwv = state;
      new PerformanceObserver((list) => {
        const entries = list.getEntries();
        const last = entries.at(-1);
        if (last) state.lcp = last.startTime;
      }).observe({ type: 'largest-contentful-paint', buffered: true });
      new PerformanceObserver((list) => {
        for (const entry of list.getEntries() as Array<
          PerformanceEntry & {
            hadRecentInput?: boolean;
            value?: number;
            sources?: Array<{ node?: Element }>;
          }
        >) {
          if (!entry.hadRecentInput) {
            const value = entry.value ?? 0;
            state.cls += value;
            state.shifts.push({
              value,
              nodes: (entry.sources ?? []).map((s) =>
                s.node ? `${s.node.tagName}#${s.node.id}` : 'unknown',
              ),
            });
          }
        }
      }).observe({ type: 'layout-shift', buffered: true });
    });

    for (const route of viewport.routes) {
      await page.goto(route, { waitUntil: 'load' });
      if (viewport.fontMs) expect(delayedFonts).toBeGreaterThan(0);
      if (viewport.jsMs) {
        expect(delayedScripts).toBeGreaterThan(0);
        await expect(page.locator('#language-notice')).toBeVisible();
      }
      await page.evaluate(async () => {
        await document.fonts.ready;
        await Promise.all(
          Array.from(document.images, (img) =>
            img.complete ? img.decode().catch(() => {}) : Promise.resolve(),
          ),
        );
        await new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r)));
      });
      await expect
        .poll(() =>
          page.evaluate(() => (window as unknown as { __cwv?: { lcp: number } }).__cwv?.lcp ?? 0),
        )
        .toBeGreaterThan(0);

      const metrics = await page.evaluate(
        () =>
          (
            window as unknown as {
              __cwv: {
                lcp: number;
                cls: number;
                shifts: Array<{ value: number; nodes: string[] }>;
              };
            }
          ).__cwv,
      );
      test.info().annotations.push({
        type: 'lab',
        description: `${route} ${viewport.width}px CLS=${metrics.cls} LCP=${metrics.lcp}ms`,
      });
      expect(
        metrics.cls,
        `${route} CLS (${viewport.name}) shifts=${JSON.stringify(metrics.shifts)}`,
      ).toBeLessThanOrEqual(0.05);
      expect(metrics.lcp, `${route} LCP (${viewport.name})`).toBeLessThanOrEqual(2500);
    }
  });
}
