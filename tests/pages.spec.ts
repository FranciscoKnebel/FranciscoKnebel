import AxeBuilder from '@axe-core/playwright';
import { expect, test } from '@playwright/test';
import { globSync } from 'node:fs';

const routes = globSync('**/*.html', { cwd: 'dist' }).map(
  (file) => '/' + file.replace(/index\.html$/, ''),
);

for (const route of routes) {
  test(`accessible layout and anchors on ${route}`, async ({ page }) => {
    await page.route(/^https:/, (route) => route.abort());
    await page.setViewportSize({ width: 320, height: 900 });
    await page.goto(route);
    await expect(page.locator('h1')).toHaveCount(1);
    await expect(page.locator('main#main[tabindex="-1"]')).toHaveCount(1);
    await expect(page.locator('a.skip')).toHaveAttribute('href', '#main');
    const missing = await page
      .locator('a[href^="#"]')
      .evaluateAll((links) =>
        links
          .map((a) => a.getAttribute('href')!.slice(1))
          .filter((id) => !document.getElementById(decodeURIComponent(id))),
      );
    expect(missing).toEqual([]);
    for (const colorScheme of ['light', 'dark'] as const) {
      await page.emulateMedia({ colorScheme, reducedMotion: 'reduce' });
      await page.evaluate(async (open) => {
        document.querySelectorAll('details').forEach((el) => {
          el.open = open;
        });
        await document.fonts.ready;
      }, colorScheme === 'dark');
      expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(
        320,
      );
      const { violations } = await new AxeBuilder({ page }).analyze();
      expect(violations.map(({ id, nodes }) => [id, nodes.map((node) => node.target)])).toEqual([]);
    }
  });
}

test('internal links and their fragments resolve across the built site', async ({
  page,
  baseURL,
}) => {
  const localFiles = new Set(globSync('**/*', { cwd: 'dist' }).map((file) => '/' + file));
  const targets = new Map<string, Set<string>>();
  const references: Array<[string, string]> = [];
  await page.route(/^https:/, (route) => route.abort());
  for (const path of routes) {
    await page.goto(path);
    const info = await page.evaluate(() => ({
      ids: Array.from(document.querySelectorAll('[id]'), (el) => el.id),
      links: Array.from(
        document.querySelectorAll<HTMLAnchorElement>(
          'a[href],link[rel=alternate],link[rel=canonical]',
        ),
        (el) => el.href,
      ),
    }));
    targets.set(path, new Set(info.ids));
    for (const href of info.links) references.push([path, href]);
  }
  const errors = [];
  for (const [from, href] of references) {
    const url = new URL(href);
    if (![new URL(baseURL!).origin, 'https://franciscoknebel.com'].includes(url.origin)) continue;
    const ids = targets.get(url.pathname);
    if (
      ids
        ? url.hash && !ids.has(decodeURIComponent(url.hash.slice(1)))
        : !localFiles.has(url.pathname)
    ) {
      errors.push({ from, href });
    }
  }
  expect(errors).toEqual([]);
});
