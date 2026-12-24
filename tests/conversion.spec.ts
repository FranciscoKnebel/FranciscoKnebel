import { expect, test } from '@playwright/test';
import { formatIeee } from '../src/lib/citations';
import { buildSafeMailto, hasSensitivePattern, isValidCpf, isValidLuhn } from '../src/lib/triage';

test('sensitive data guard distinguishes valid CPF, Luhn cards and credentials from normal text', () => {
  expect(isValidCpf('52998224725')).toBe(true);
  expect(isValidCpf('529.982.247-25')).toBe(true);
  expect(isValidCpf('111.111.111-11')).toBe(false);
  expect(isValidCpf('529.982.247-26')).toBe(false);

  expect(isValidLuhn('4532 0151 1283 0366')).toBe(true);
  expect(isValidLuhn('4532 0151 1283 0367')).toBe(false);
  expect(isValidLuhn('0000 0000 0000 0000')).toBe(false);
  expect(isValidLuhn('55 51 99999-1234')).toBe(false);

  expect(hasSensitivePattern('Meu CPF é 529.982.247-25')).toBe(true);
  expect(hasSensitivePattern('Cartão 4532 0151 1283 0366')).toBe(true);
  expect(hasSensitivePattern('Cartão 4532 0151 1283 0366 123')).toBe(true);
  expect(hasSensitivePattern('senha: minha-senha-secreta')).toBe(true);
  expect(hasSensitivePattern('API key: demo-example')).toBe(true);
  expect(hasSensitivePattern('access_token=demo')).toBe(true);
  expect(hasSensitivePattern('Authorization Bearer abcdef123456')).toBe(true);
  expect(
    hasSensitivePattern(
      'Palavra-chave: gêmeos digitais. Prazo 2026-10-15, telefone +55 51 99999-1234.',
    ),
  ).toBe(false);
});

test('mailto truncation handles multi-byte emoji surrogate pairs safely within 1900 chars', () => {
  const url = buildSafeMailto('contato@franciscoknebel.com', 'Contato', '😀'.repeat(290));
  expect(url.length).toBeLessThanOrEqual(1900);
  expect(() => decodeURIComponent(url)).not.toThrow();
  expect(decodeURIComponent(url)).toContain('😀');
});

test('IEEE citation preserves Portuguese particles, Oxford comma and journal formatting', () => {
  const ieee = formatIeee({
    title: 'Digital Twin Architecture',
    type: 'Journal Article',
    venue: 'Computers & Industrial Engineering',
    year: 2023,
    authors: ['Francisco Knebel', 'Gabriel S. do Nascimento', 'Edison Pignaton de Freitas'],
  });
  expect(ieee).toContain('F. Knebel, G. S. do Nascimento, and E. P. de Freitas');
  expect(ieee).not.toContain('in Computers & Industrial Engineering');
});

test('email copy button works with Clipboard API and falls back cleanly without it', async ({
  page,
}) => {
  await page.route(/^https:/, (route) => route.abort());
  await page.addInitScript(() => {
    (window as unknown as { __copied?: string }).__copied = '';
    Object.defineProperty(navigator, 'clipboard', {
      configurable: true,
      value: {
        writeText: async (text: string) => {
          (window as unknown as { __copied?: string }).__copied = text;
        },
      },
    });
  });

  await page.goto('/pt/');
  const copyBtn = page.locator('footer button[data-copy-email]');
  await expect(copyBtn).toBeVisible();
  await copyBtn.click();
  await expect(page.locator('footer .copy-status')).toHaveText('E-mail copiado.');
  expect(await page.evaluate(() => (window as unknown as { __copied?: string }).__copied)).toBe(
    'contato@franciscoknebel.com',
  );

  // Fallback when Clipboard API throws
  await page.evaluate(() => {
    Object.defineProperty(navigator, 'clipboard', {
      configurable: true,
      value: {
        writeText: async () => {
          throw new Error('Blocked');
        },
      },
    });
  });
  await copyBtn.click();
  await expect(page.locator('footer .copy-status')).toContainText('Ctrl+C');
});

test('email link recovers text-only, href-only and combined proxy obfuscation', async ({
  page,
}) => {
  await page.route(/^https:/, (route) => route.abort());
  const email = 'contato@franciscoknebel.com';
  const maskedText = '[email&#160;protected]';
  const maskedHref = '/cdn-cgi/l/email-protection#deadbeef';
  for (const variant of ['text', 'href', 'both']) {
    let served = '';
    await page.route(
      '/',
      async (route) => {
        const response = await route.fetch();
        served = await response.text();
        if (variant !== 'href') {
          // Astro adds scoped attributes to the word break inside the address.
          served = served.replace(/contato@<wbr\b[^>]*>franciscoknebel\.com/, maskedText);
        }
        if (variant !== 'text') {
          served = served.replace(`href="mailto:${email}"`, `href="${maskedHref}"`);
        }
        await route.fulfill({ response, body: served });
      },
      { times: 1 },
    );
    await page.goto('/');
    expect(served.includes(maskedText), variant).toBe(variant !== 'href');
    expect(served.includes(maskedHref), variant).toBe(variant !== 'text');
    const link = page.locator('#footer-email');
    await expect(link).toContainText(email);
    await expect(link).toHaveAttribute('href', `mailto:${email}`);
  }
});

test('contact triage builds drafts locally, blocks sensitive data and prevents form submit leaks', async ({
  page,
}) => {
  await page.route(/^https:/, (route) => route.abort());
  await page.goto('/pt/');
  const panel = page.locator('#contact-triage-panel');
  await panel.locator('summary').click();

  const alert = panel.locator('[role="alert"]');
  await expect(alert).toBeAttached();
  await expect(alert).toHaveText('');

  const copyBtn = panel.locator('[data-triage-copy]');
  const mailto = panel.locator('[data-triage-mailto]');
  await expect(copyBtn).toBeDisabled();
  await expect(mailto).toHaveAttribute('aria-disabled', 'true');
  await expect(mailto).not.toHaveAttribute('href', /.+/);

  // Selecting consulting reveals pointer to knebel.inf.br
  await panel.locator('input[data-topic-id="consulting"]').check();
  await expect(panel.locator('[data-consulting-hint]')).toBeVisible();

  await panel.locator('#triage-context').fill('Convite para palestra sobre gêmeos digitais.');
  await panel.locator('#triage-reference').fill('Outubro de 2026');
  await panel.locator('#triage-reference').press('Enter');
  expect(new URL(page.url()).search).toBe('');

  await expect(copyBtn).toBeEnabled();
  await expect(mailto).toHaveAttribute('href', /^mailto:contato@franciscoknebel\.com\?subject=/);
  await expect(panel.locator('#triage-preview')).toContainText('gêmeos digitais');

  // Replacing with long emoji draft updates href cleanly without URIError or stale text
  await panel.locator('#triage-context').fill('😀'.repeat(290));
  const emojiHref = await mailto.getAttribute('href');
  expect(emojiHref).toBeTruthy();
  expect(emojiHref!.length).toBeLessThanOrEqual(1900);
  expect(decodeURIComponent(emojiHref!)).not.toContain('gêmeos digitais');
  expect(decodeURIComponent(emojiHref!)).toContain('😀');

  // Sensitive data blocks both copy and mailto
  await panel.locator('#triage-context').fill('Segue meu CPF 529.982.247-25 para cadastro');
  await expect(alert).toContainText('dado sensível');
  await expect(copyBtn).toBeDisabled();
  await expect(mailto).toHaveAttribute('aria-disabled', 'true');
  await expect(mailto).not.toHaveAttribute('href', /.+/);

  await panel.locator('[data-triage-reset]').click();
  await expect(alert).toHaveText('');
  await expect(panel.locator('#triage-context')).toHaveValue('');
});

test('publications offer BibTeX, IEEE and ABNT citation switching with resilient copy', async ({
  page,
}) => {
  await page.route(/^https:/, (route) => route.abort());
  await page.addInitScript(() => {
    (window as unknown as { __copied?: string }).__copied = '';
    Object.defineProperty(navigator, 'clipboard', {
      configurable: true,
      value: {
        writeText: async (text: string) => {
          (window as unknown as { __copied?: string }).__copied = text;
        },
      },
    });
  });

  await page.goto('/publications/');
  const first = page.locator('.publication').first();
  await first.locator('summary').click();
  const pre = first.locator('pre');
  await expect(pre).toContainText('@');

  await first.locator('button[data-format="ieee"]').click();
  await expect(first.locator('button[data-format="ieee"]')).toHaveAttribute('aria-pressed', 'true');
  await expect(pre).not.toContainText('@');
  await expect(pre).toContainText('"');

  await first.locator('button[data-format="abnt"]').click();
  await expect(first.locator('button[data-format="abnt"]')).toHaveAttribute('aria-pressed', 'true');
  await first.locator('[data-citation-copy]').click();
  await expect(first.locator('[role="status"]')).toHaveText('Citation copied.');
  const copied = await page.evaluate(() => (window as unknown as { __copied?: string }).__copied);
  expect(copied).toBe(await pre.textContent());
});

test.describe('no client scripts', () => {
  test.use({ javaScriptEnabled: false });

  test('contact checklist and BibTeX remain useful without JavaScript', async ({ page }) => {
    await page.goto('/pt/');
    const panel = page.locator('#contact-triage-panel');
    await panel.locator('summary').click();
    await expect(panel.locator('.triage-list li')).toHaveCount(4);
    await expect(panel.locator('#contact-triage')).toBeHidden();
    await expect(page.locator('#footer-email')).toHaveAttribute(
      'href',
      'mailto:contato@franciscoknebel.com',
    );
  });
});
