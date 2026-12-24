import { expect, test } from '@playwright/test';

test.beforeEach(async ({ page }) => {
  await page.route(/^https:/, (route) => route.abort());
});

for (const home of ['/', '/pt/']) {
  test(`the redesigned home works without scripts on ${home}`, async ({ browser }) => {
    const context = await browser.newContext({
      javaScriptEnabled: false,
      reducedMotion: 'reduce',
      viewport: { width: 320, height: 800 },
    });
    const page = await context.newPage();
    await page.goto(home);
    await expect(page.locator('#menu')).toBeHidden();
    await expect(page.locator('#sections a:visible')).toHaveCount(5);
    await expect(page.locator('button[data-copy-email]:visible')).toHaveCount(0);
    await expect(page.locator('header')).toHaveCSS('position', 'static');
    await page.keyboard.press('Tab');
    await expect(page.locator('.skip')).toBeFocused();
    await page.keyboard.press('Enter');
    await expect(page.locator('main')).toBeFocused();
    await expect(page.locator('#about svg[aria-hidden="true"]').last()).toBeVisible();
    await expect(page.locator('#about a[href="#projects"]')).toBeVisible();
    await page.locator('#sections a[href="#experience"]').press('Enter');
    const university = page.locator('#experience details').filter({ hasText: 'PeTWIN' });
    await university.locator('summary').press('Enter');
    await expect(university.locator('a[href^="https://www.petwin.org/"]')).toHaveCount(2);
    await university.locator('a[href="#research"]').press('Enter');
    await expect(page.locator('#research h2')).toBeInViewport();
    await expect(page.locator('#research li').first()).toBeInViewport();
    await context.close();
  });
}

test('the mobile menu closes on Escape, focus exit and desktop resize', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto('/pt/');
  const menu = page.locator('#menu');
  const links = page.locator('#sections');
  await menu.press('Enter');
  await page.keyboard.press('Tab');
  await expect(links.getByRole('link').first()).toBeFocused();
  await page.keyboard.press('Escape');
  await expect(links).toBeHidden();
  await expect(menu).toBeFocused();
  await menu.click();
  await page.locator('#about a').first().focus();
  await expect(links).toBeHidden();
  await menu.click();
  await page.setViewportSize({ width: 1200, height: 800 });
  await expect(menu).toHaveAttribute('aria-expanded', 'false');
  await page.setViewportSize({ width: 768, height: 800 });
  await expect(links).toBeHidden();
});

test('section links account for the sticky header and reduced motion', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.goto('/pt/');
  await expect(page.locator('html')).toHaveCSS('scroll-behavior', 'auto');
  await page.locator('#sections a[href="#projects"]').click();
  const start = await page.locator('#projects').evaluate((el) => el.getBoundingClientRect().top);
  const header = await page.locator('header').evaluate((el) => el.getBoundingClientRect().bottom);
  expect(start).toBeGreaterThanOrEqual(header - 1);
});
