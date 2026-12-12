import { expect, test } from '@playwright/test';
import { readFile, writeFile } from 'node:fs/promises';
import { collect, update } from '../scripts/update-github.mjs';

const profile = { login: 'FranciscoKnebel', public_repos: 3, followers: 5 };
const repository = { id: 1, private: false, fork: false, language: 'TypeScript' };

test('a partial or failed update preserves the last snapshot', async ({}, info) => {
  const file = info.outputPath('github.json');
  await writeFile(file, 'original');
  for (const batch of [[repository], [repository, repository, repository], null]) {
    await expect(
      update(file, async (url: string) => {
        if (!url.includes('/repos?')) return profile;
        if (batch === null) throw new Error('offline');
        return batch;
      }),
    ).rejects.toThrow();
    expect(await readFile(file, 'utf8')).toBe('original');
  }
});

test('only non-fork repositories with a primary language contribute to the list', async () => {
  const data = await collect(async (url: string) =>
    url.includes('/repos?')
      ? [repository, { ...repository, id: 2, fork: true }, { ...repository, id: 3, language: null }]
      : profile,
  );
  expect(data.repositories).toBe(3);
  expect(data.languages).toEqual([{ name: 'TypeScript', count: 1 }]);
});

test('the stats anchor reveals the local calendar in both themes', async ({ page }) => {
  await page.route('https://**', (route) => route.abort());
  await page.goto('/pt/');
  await page.locator('#sections a[href="#stats"]').click();
  await expect(page.locator('#stats time')).toBeVisible();
  const image = page.locator('#stats img');
  for (const colorScheme of ['light', 'dark'] as const) {
    await page.emulateMedia({ colorScheme });
    await expect
      .poll(() => image.evaluate((el: HTMLImageElement) => el.currentSrc))
      .toContain(colorScheme === 'dark' ? 'profile-night-view' : 'profile-gitblock');
    await expect.poll(() => image.evaluate((el: HTMLImageElement) => el.naturalWidth)).toBe(1280);
  }
});
