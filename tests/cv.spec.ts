import { expect, test } from '@playwright/test';
import { readFile } from 'node:fs/promises';
import experiences from '../src/data/experiences.json' with { type: 'json' };

function expectTwoPages(bytes: Buffer) {
  expect(bytes.subarray(0, 5).toString()).toBe('%PDF-');
  expect(bytes.toString('latin1').match(/\/Type\s*\/Page\b/g)).toHaveLength(2);
}

for (const lang of ['en', 'pt'] as const) {
  const home = lang === 'pt' ? '/pt/' : '/';
  test('print the ' + lang + ' CV without navigation', async ({ page }) => {
    await page.goto(home);
    await page.locator('#experience .heading a').click();
    await expect(page).toHaveURL(home + 'cv/');
    await expect(page.locator('h1')).toContainText('Francisco Paiva Knebel');
    for (const job of experiences) {
      await expect(page.locator('main')).toContainText(job.summary[lang]);
    }
    await expect(page.locator('#print-cv')).toBeVisible();
    await page.emulateMedia({ media: 'print' });
    await expect(page.locator('nav')).toBeHidden();
    await expect(page.locator('footer')).toBeHidden();
    await expect(page.locator('#print-cv')).toBeHidden();
    await page.evaluate(() => document.fonts.ready);
    expectTwoPages(await page.pdf({ preferCSSPageSize: true }));
  });

  test.describe('download ' + lang + ' without client scripts', () => {
    test.use({ javaScriptEnabled: false });
    test('the link serves the localized two-page PDF with embedded fonts', async ({ page }) => {
      await page.goto(home + 'cv/');
      await expect(page.locator('#print-cv')).toBeHidden();
      const link = page.locator('main a[download]');
      const name = 'francisco-knebel-' + lang + '.pdf';
      await expect(link).toHaveAttribute('href', '/cv/' + name);
      const saved = page.waitForEvent('download');
      await link.click();
      const file = await saved;
      expect(file.suggestedFilename()).toBe(name);
      const bytes = await readFile(await file.path());
      expectTwoPages(bytes);
      const pdf = bytes.toString('latin1');
      expect(pdf).toContain('/FontFile2');
      expect(pdf).toContain('franciscoknebel.com' + home + 'publications/');
    });
  });
}
