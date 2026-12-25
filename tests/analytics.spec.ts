import { expect, test, type Page, type BrowserContext } from '@playwright/test';
import { execFileSync } from 'node:child_process';
import { existsSync, globSync, readFileSync, rmSync } from 'node:fs';
import path from 'node:path';
import { buildCampaignUrl, campaignFields } from '../src/lib/campaigns';
import { pagePath } from '../src/lib/routes';

const origin = 'https://franciscoknebel.com';
const testId = 'G-TEST123456';
const gaScriptUrl = `https://www.googletagmanager.com/gtag/js?id=${testId}`;
const gaOutDir = '.astro/test-ga4';

const mimeTypes: Record<string, string> = {
  '.html': 'text/html; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.ico': 'image/x-icon',
  '.woff2': 'font/woff2',
  '.webmanifest': 'application/manifest+json; charset=utf-8',
  '.bib': 'text/plain; charset=utf-8',
  '.xml': 'application/xml; charset=utf-8',
};

async function mountStaticOrigin(target: Page | BrowserContext, dir: string, hostOrigin = origin) {
  await target.route(`${hostOrigin}/**`, (route) => {
    const url = new URL(route.request().url());
    const rel = url.pathname.endsWith('/') ? `${url.pathname}index.html` : url.pathname;
    const filePath = path.join(dir, rel.replace(/^\//, ''));
    if (!existsSync(filePath)) {
      return route.fulfill({ status: 404, body: 'Not found' });
    }
    const ext = path.extname(filePath);
    return route.fulfill({
      status: 200,
      contentType: mimeTypes[ext] ?? 'application/octet-stream',
      body: readFileSync(filePath),
    });
  });
}

async function dataLayerCommands(page: Page) {
  return page.evaluate(() =>
    (window.dataLayer ?? []).map((entry) => Array.from(entry as ArrayLike<unknown>)),
  );
}

test('default build without PUBLIC_GA_MEASUREMENT_ID omits GA4, banner and hardcoded IDs', async ({
  page,
}) => {
  for (const file of globSync('**/*.{html,js}', { cwd: 'dist' })) {
    const content = readFileSync(path.join('dist', file), 'utf8');
    expect(content, file).not.toMatch(
      /googletagmanager\.com|google-analytics\.com|G-80D0XB0GGG|analytics_storage|dataLayer/,
    );
  }

  const external: string[] = [];
  page.on('request', (req) => {
    const url = req.url();
    if (!url.startsWith('http://127.0.0.1')) external.push(url);
  });

  for (const route of ['/', '/pt/', '/privacy/', '/pt/privacidade/']) {
    await page.goto(route);
    await expect(page.locator('#analytics-banner')).toHaveCount(0);
    await expect(page.locator('button[aria-controls="analytics-banner"]')).toHaveCount(0);
    expect(await page.evaluate(() => window.dataLayer)).toBeUndefined();
  }
  expect(external).toEqual([]);
  expect(await page.context().cookies()).toEqual([]);
});

test('UTM allowlist accepts approved campaign tags, rejects untrusted values and CLI generates valid links', () => {
  expect(
    campaignFields(
      new URLSearchParams(
        'utm_source=LinkedIn&utm_medium=social&utm_campaign=cv&utm_term=secret&email=a@b.com',
      ),
    ),
  ).toEqual({
    campaign_source: 'linkedin',
    campaign_medium: 'social',
    campaign_name: 'cv',
  });

  expect(
    campaignFields(new URLSearchParams('utm_source=evil&utm_medium=cpc&utm_campaign=user@a.com')),
  ).toEqual({});

  expect(buildCampaignUrl(origin, 'pt', 'cv', 'linkedin', 'social', pagePath)).toBe(
    'https://franciscoknebel.com/pt/cv/?utm_source=linkedin&utm_medium=social&utm_campaign=cv',
  );
  expect(buildCampaignUrl(origin, 'pt', 'cv', 'unknown', 'social', pagePath)).toBeNull();

  const cliOut = execFileSync(
    process.execPath,
    ['scripts/campanha.mjs', 'pt', 'cv', 'linkedin', 'social'],
    { encoding: 'utf8' },
  ).trim();
  expect(cliOut).toBe(
    'https://franciscoknebel.com/pt/cv/?utm_source=linkedin&utm_medium=social&utm_campaign=cv',
  );
});

test.describe.serial('GA4 build with PUBLIC_GA_MEASUREMENT_ID configured', () => {
  test.beforeAll(() => {
    rmSync(gaOutDir, { recursive: true, force: true });
    execFileSync('npx', ['--no-install', 'astro', 'build', '--outDir', gaOutDir], {
      env: { ...process.env, PUBLIC_GA_MEASUREMENT_ID: testId },
      stdio: 'pipe',
    });
  });

  test.afterAll(() => {
    rmSync(gaOutDir, { recursive: true, force: true });
  });

  test('stays silent off-origin and on noindex pages', async ({ page }) => {
    await mountStaticOrigin(page, gaOutDir, 'https://preview.invalid');
    await page.goto('https://preview.invalid/pt/');
    await expect(page.locator('#analytics-banner')).toBeHidden();
    expect(await dataLayerCommands(page)).toEqual([]);

    await mountStaticOrigin(page, gaOutDir, origin);
    await page.goto(`${origin}/search/`);
    await expect(page.locator('#analytics-banner')).toHaveCount(0);
    expect(await dataLayerCommands(page)).toEqual([]);
  });

  test('declining keeps zero Google requests, zero cookies and persists across pages', async ({
    page,
  }) => {
    await mountStaticOrigin(page, gaOutDir);
    const googleRequests: string[] = [];
    page.on('request', (req) => {
      if (/googletagmanager|google-analytics/.test(req.url())) googleRequests.push(req.url());
    });

    await page.goto(`${origin}/pt/`);
    await expect(page.locator('#analytics-banner')).toBeVisible();
    expect(await page.evaluate(() => localStorage.length)).toBe(0);

    await page.locator('#analytics-banner [data-decline]').click();
    await expect(page.locator('#analytics-banner')).toBeHidden();
    await page.goto(`${origin}/projects/`);
    await expect(page.locator('#analytics-banner')).toBeHidden();

    // Reopen from footer cookie settings button
    await page.locator('button[aria-controls="analytics-banner"]').click();
    await expect(page.locator('#analytics-banner')).toBeVisible();

    expect(googleRequests).toEqual([]);
    expect(await dataLayerCommands(page)).toEqual([]);
    expect(await page.context().cookies()).toEqual([]);
  });

  test('accepting fires gtag(set) before gtag(js), single canonical page_view and sanitized UTMs', async ({
    page,
  }) => {
    await mountStaticOrigin(page, gaOutDir);
    const requests: string[] = [];
    await page.route(gaScriptUrl, (route) => {
      requests.push(route.request().url());
      return route.fulfill({ contentType: 'text/javascript', body: '' });
    });

    const routePath = '/pt/cv/';
    await page.goto(
      `${origin}${routePath}?utm_source=linkedin&utm_medium=social&utm_campaign=cv&email=private@example.org#top`,
      { referer: 'https://www.google.com/search?q=private' },
    );

    expect(requests).toEqual([]);
    await page.locator('#analytics-banner [data-accept]').click();
    await expect.poll(() => requests.length).toBe(1);

    const cmds = await dataLayerCommands(page);
    expect(cmds.slice(0, 2)).toEqual([
      [
        'consent',
        'default',
        {
          analytics_storage: 'denied',
          ad_storage: 'denied',
          ad_user_data: 'denied',
          ad_personalization: 'denied',
        },
      ],
      ['consent', 'update', { analytics_storage: 'granted' }],
    ]);

    const setIdx = cmds.findIndex(([cmd]) => cmd === 'set');
    const jsIdx = cmds.findIndex(([cmd]) => cmd === 'js');
    const configIdx = cmds.findIndex(([cmd]) => cmd === 'config');
    expect(setIdx).toBeGreaterThan(-1);
    expect(jsIdx).toBeGreaterThan(setIdx);
    expect(configIdx).toBeGreaterThan(jsIdx);

    const expectedConfig = expect.objectContaining({
      send_page_view: false,
      allow_google_signals: false,
      allow_ad_personalization_signals: false,
      cookie_expires: 90 * 86400,
      cookie_update: false,
      page_location: origin + routePath,
      page_referrer: 'https://www.google.com',
      campaign_source: 'linkedin',
      campaign_medium: 'social',
      campaign_name: 'cv',
    });
    expect(cmds[setIdx]).toEqual(['set', expectedConfig]);
    expect(cmds[configIdx]).toEqual(['config', testId, expectedConfig]);

    const pageViews = cmds.filter(([cmd, name]) => cmd === 'event' && name === 'page_view');
    expect(pageViews).toHaveLength(1);
    expect(pageViews[0][2]).toMatchObject({
      send_to: testId,
      site_language: 'pt-BR',
      content_group: 'cv',
    });
    expect(JSON.stringify(cmds)).not.toMatch(/private@example\.org|search\?q=private/);
  });

  test('revocation clears _ga cookies, syncs across tabs and respects 180-day expiry', async ({
    context,
  }) => {
    await mountStaticOrigin(context, gaOutDir);
    await context.route(gaScriptUrl, (route) =>
      route.fulfill({ contentType: 'text/javascript', body: '' }),
    );

    const page = await context.newPage();
    await page.goto(`${origin}/privacy/`);
    await page.locator('#analytics-banner [data-accept]').click();
    await expect(page.locator('#analytics')).toHaveAttribute('aria-pressed', 'true');

    // Simulate _ga cookies created by Google Tag
    await context.addCookies([
      {
        name: '_ga',
        value: 'GA1.1.12345.67890',
        domain: 'franciscoknebel.com',
        path: '/',
        secure: true,
      },
      {
        name: `_ga_${testId.slice(2)}`,
        value: 'GS1.1.12345',
        domain: 'franciscoknebel.com',
        path: '/',
        secure: true,
      },
    ]);

    const otherTab = await context.newPage();
    await otherTab.goto(`${origin}/`);
    await expect(otherTab.locator('#ga-script')).toHaveCount(1);

    // Revoke via Privacy page toggle
    await page.locator('#analytics').click();
    await expect(page.locator('#analytics')).toHaveAttribute('aria-pressed', 'false');
    await expect
      .poll(() => otherTab.evaluate((id) => window[`ga-disable-${id}` as keyof Window], testId))
      .toBe(true);

    const remainingGaCookies = (await context.cookies()).filter((c) => c.name.startsWith('_ga'));
    expect(remainingGaCookies).toEqual([]);

    // Expired preference triggers fresh prompt instead of enabling GA
    await page.evaluate((id) => {
      localStorage.setItem(
        `fk:analytics:v1:${id}`,
        JSON.stringify({ choice: 'granted', expires: Date.now() - 1000 }),
      );
    }, testId);
    await page.reload();
    await expect(page.locator('#analytics-banner')).toBeVisible();
    await expect(page.locator('#ga-script')).toHaveCount(0);
    await otherTab.close();
  });

  test('tracks conversion events with fixed identifiers and zero PII', async ({ page }) => {
    await mountStaticOrigin(page, gaOutDir);
    await page.route(gaScriptUrl, (route) =>
      route.fulfill({ contentType: 'text/javascript', body: '' }),
    );
    await page.addInitScript(() => {
      Object.defineProperty(navigator, 'clipboard', {
        configurable: true,
        value: { writeText: async () => {} },
      });
    });

    await page.goto(`${origin}/pt/`);
    await page.locator('#analytics-banner [data-accept]').click();
    // Prevent external mailto/navigation during event assertions
    await page.evaluate(() => {
      document.addEventListener('click', (e) => {
        if ((e.target as Element)?.closest('a')) e.preventDefault();
      });
    });

    await page.locator('footer button[data-copy-email]').click();
    await page.locator('#footer-email').click();
    await page.locator('nav a[data-contact-cta="nav"]').click();

    await page.locator('#contact-triage-panel summary').click();
    await page.locator('#triage-context').fill('Texto privado que nunca deve ir para o analytics');
    await page.locator('[data-triage-copy]').click();

    const cmds = await dataLayerCommands(page);
    const events = cmds
      .filter(([cmd]) => cmd === 'event')
      .map(([, name, params]) => [name, params]);
    expect(events).toEqual(
      expect.arrayContaining([
        ['email_copy', expect.objectContaining({ link_position: 'footer' })],
        ['email_click', expect.objectContaining({ link_position: 'footer' })],
        ['contact_cta_click', expect.objectContaining({ link_position: 'nav' })],
        [
          'contact_draft_copy',
          expect.objectContaining({ selected_topic: 'engineering', link_position: 'triage' }),
        ],
      ]),
    );
    expect(JSON.stringify(cmds)).not.toMatch(/Texto privado|contato@franciscoknebel\.com/);
  });

  test('blocked storage degrades gracefully and preserves temporary consent across visibility changes', async ({
    page,
  }) => {
    await mountStaticOrigin(page, gaOutDir);
    await page.route(gaScriptUrl, (route) =>
      route.fulfill({ contentType: 'text/javascript', body: '' }),
    );
    await page.addInitScript(() => {
      Object.defineProperty(window, 'localStorage', {
        get() {
          throw new Error('Blocked');
        },
      });
    });

    await page.goto(`${origin}/privacy/`);
    await page.locator('#analytics').click();
    await expect(page.locator('#analytics')).toHaveAttribute('aria-pressed', 'true');
    await expect(page.locator('#temporary-choice')).toBeVisible();
    await expect(page.locator('#analytics-banner')).toBeHidden();

    // Returning to the tab must keep the in-memory temporary consent active
    await page.evaluate(() => {
      document.dispatchEvent(new Event('visibilitychange'));
    });
    await expect(page.locator('#analytics')).toHaveAttribute('aria-pressed', 'true');
    await expect(page.locator('#analytics-banner')).toBeHidden();

    // Opening cookie settings keeps in-memory state synced instead of flipping back to false
    await page.locator('button[aria-controls="analytics-banner"]').click();
    await expect(page.locator('#analytics')).toHaveAttribute('aria-pressed', 'true');
    await expect(page.locator('#analytics-banner [data-decline]')).toHaveText('Revoke');
    await page.keyboard.press('Escape');
    await expect(page.locator('#analytics-banner')).toBeHidden();
  });

  test('revocation erases stored grant even when localStorage.setItem fails', async ({ page }) => {
    await mountStaticOrigin(page, gaOutDir);
    await page.route(gaScriptUrl, (route) =>
      route.fulfill({ contentType: 'text/javascript', body: '' }),
    );

    await page.goto(`${origin}/privacy/`);
    await page.locator('#analytics-banner [data-accept]').click();
    await expect(page.locator('#analytics')).toHaveAttribute('aria-pressed', 'true');

    // Simulate quota/write error during revocation while removeItem still works
    await page.evaluate(() => {
      Storage.prototype.setItem = () => {
        throw new Error('QuotaExceededError');
      };
    });

    await page.locator('#analytics').click();
    await expect(page.locator('#analytics')).toHaveAttribute('aria-pressed', 'false');
    await expect(page.locator('#temporary-choice')).toBeVisible();
    const storedAfterRevoke = await page.evaluate(
      (id) => localStorage.getItem(`fk:analytics:v1:${id}`),
      testId,
    );
    expect(storedAfterRevoke).toBeNull();

    // Reloading must NOT re-enable analytics
    await page.reload();
    await expect(page.locator('#analytics-banner')).toBeVisible();
    await expect(page.locator('#ga-script')).toHaveCount(0);
  });

  test('a failed write keeps the temporary grant over a saved refusal until a newer choice arrives', async ({
    context,
  }) => {
    await mountStaticOrigin(context, gaOutDir);
    await context.route(gaScriptUrl, (route) =>
      route.fulfill({ contentType: 'text/javascript', body: '' }),
    );
    const page = await context.newPage();
    await page.goto(`${origin}/privacy/`);
    await page.locator('#analytics-banner [data-decline]').click();
    await page.evaluate(() => {
      Storage.prototype.setItem = () => {
        throw new Error('QuotaExceededError');
      };
    });
    const toggle = page.locator('#analytics');
    await toggle.click();
    await expect(page.locator('#temporary-choice')).toBeVisible();
    await page.evaluate(() => {
      document.dispatchEvent(new Event('visibilitychange'));
      window.dispatchEvent(new PageTransitionEvent('pageshow', { persisted: true }));
    });
    await page.locator('button[aria-controls="analytics-banner"]').click();
    await expect(toggle).toHaveAttribute('aria-pressed', 'true');
    await expect(page.locator('[data-decline]')).toHaveText('Revoke');
    await page.keyboard.press('Escape');

    const other = await context.newPage();
    await other.goto(`${origin}/privacy/`);
    await expect(other.locator('#ga-script')).toHaveCount(0);
    await other.locator('button[aria-controls="analytics-banner"]').click();
    await other.locator('[data-decline]').click();
    await expect(toggle).toHaveAttribute('aria-pressed', 'false');
    await expect(page.locator('#temporary-choice')).toBeHidden();
  });

  for (const trigger of ['pageshow', 'timer', 'event'] as const) {
    test(`an expired tab respects a newer stored preference on ${trigger}`, async ({ page }) => {
      await mountStaticOrigin(page, gaOutDir);
      await page.route(gaScriptUrl, (route) =>
        route.fulfill({ contentType: 'text/javascript', body: '' }),
      );
      const key = `fk:analytics:v1:${testId}`;
      const now = Date.UTC(2026, 0, 1);
      await page.clock.install({ time: now - 10000 });
      await page.clock.pauseAt(now);
      await page.addInitScript(
        ({ key, now }) => {
          localStorage.setItem(key, JSON.stringify({ choice: 'granted', expires: now + 1000 }));
        },
        { key, now },
      );
      await page.goto(`${origin}/privacy/`);
      await expect(page.locator('#analytics')).toHaveAttribute('aria-pressed', 'true');
      // Simulate a newer write while this page is suspended, without a storage event.
      const replacement = {
        choice: trigger === 'pageshow' ? 'granted' : 'denied',
        expires: now + 60000,
      };
      await page.evaluate(
        ({ key, replacement }) => {
          localStorage.setItem(key, JSON.stringify(replacement));
        },
        { key, replacement },
      );
      if (trigger === 'timer') {
        await page.clock.fastForward(1500);
      } else {
        await page.clock.setSystemTime(now + 1500);
        await page.evaluate((trigger) => {
          if (trigger === 'pageshow') {
            window.dispatchEvent(new PageTransitionEvent('pageshow', { persisted: true }));
          } else {
            document.dispatchEvent(new CustomEvent('site:email-copy'));
          }
        }, trigger);
      }
      expect(await page.evaluate((key) => localStorage.getItem(key), key)).toBe(
        JSON.stringify(replacement),
      );
      await expect(page.locator('#analytics')).toHaveAttribute(
        'aria-pressed',
        String(replacement.choice === 'granted'),
      );
      await expect(page.locator('#analytics-banner')).toBeHidden();
      const commands = await dataLayerCommands(page);
      expect(commands.filter(([, name]) => name === 'page_view')).toHaveLength(1);
      expect(commands.filter(([, name]) => name === 'email_copy')).toHaveLength(0);
    });
  }

  test('expired consent stops emitting events and clears cookies while tab stays open', async ({
    context,
  }) => {
    await mountStaticOrigin(context, gaOutDir);
    await context.route(gaScriptUrl, (route) =>
      route.fulfill({ contentType: 'text/javascript', body: '' }),
    );

    const page = await context.newPage();
    await page.clock.install();
    await page.addInitScript((id) => {
      localStorage.setItem(
        `fk:analytics:v1:${id}`,
        JSON.stringify({ choice: 'granted', expires: Date.now() + 60000 }),
      );
    }, testId);

    await page.goto(`${origin}/pt/`);
    await context.addCookies([
      { name: '_ga', value: 'GA1.1.1.2', domain: 'franciscoknebel.com', path: '/', secure: true },
    ]);
    await page.evaluate(() => {
      document.addEventListener('click', (e) => {
        if ((e.target as Element)?.closest('a')) e.preventDefault();
      });
    });

    // Wait past expiry without reloading or switching tabs
    await page.clock.fastForward(61000);
    await expect(page.locator('#analytics-banner')).toBeVisible();
    const cookies = (await context.cookies()).filter((c) => c.name.startsWith('_ga'));
    expect(cookies).toEqual([]);

    const beforeClick = await dataLayerCommands(page);
    await page.locator('#footer-email').click();
    const afterClick = await dataLayerCommands(page);
    const emailClicks = afterClick.filter(
      ([cmd, name]) => cmd === 'event' && name === 'email_click',
    );
    expect(emailClicks).toEqual([]);
    expect(afterClick.length).toBe(beforeClick.length);
  });
});
