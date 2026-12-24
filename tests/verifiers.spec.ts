import { expect, test } from '@playwright/test';
import { readFileSync } from 'node:fs';
import { revision, creationDate } from '../src/lib/build-info';
import { checkHttps } from '../scripts/verificar-https.mjs';
import { checkHeaders } from '../scripts/verificar-cabecalhos.mjs';
import {
  checkPublication,
  extractTags,
  isAllowedByRobots,
  parseRobotsRules,
} from '../scripts/verificar-publicacao.mjs';

test('verificar:https validates 200 on apex HTTPS and 301 preserving path and UTMs on variants', async () => {
  const okRequest = async (input: string | URL) => {
    const url = new URL(input);
    if (url.protocol === 'https:' && url.host === 'franciscoknebel.com') {
      return new Response('ok', { status: 200 });
    }
    return new Response('', {
      status: 301,
      headers: {
        location: `https://franciscoknebel.com${url.pathname}${url.search}`,
      },
    });
  };

  const ok = await checkHttps({ request: okRequest as typeof fetch });
  expect(ok.errors).toEqual([]);
  expect(ok.checked).toBe(12);

  const strippedQueryRequest = async (input: string | URL) => {
    const url = new URL(input);
    if (url.protocol === 'https:' && url.host === 'franciscoknebel.com') {
      return new Response('ok', { status: 200 });
    }
    return new Response('', {
      status: 301,
      headers: { location: `https://franciscoknebel.com${url.pathname}` },
    });
  };

  const failed = await checkHttps({ request: strippedQueryRequest as typeof fetch });
  expect(failed.errors.length).toBeGreaterThan(0);
});

test('verificar:cabecalhos strictly validates CSP directives, Permissions-Policy and immutable cache', async () => {
  const headersConfig = JSON.parse(readFileSync('infra/cloudflare/headers.json', 'utf8'));
  const baseHeaders = Object.fromEntries(
    Object.entries(
      headersConfig.action_parameters.headers as Record<string, { value: string }>,
    ).map(([k, v]) => [k, v.value]),
  );

  function makeMock(
    overrideHeaders: Record<string, string> = {},
    assetCache = 'public, max-age=31536000, immutable',
    bodyExtra = '',
  ) {
    return (async (input: string | URL) => {
      const url = new URL(input);
      if (url.pathname.startsWith('/_astro/')) {
        return new Response('body{}', {
          status: 200,
          headers: { 'cache-control': assetCache },
        });
      }
      return new Response(
        `<html><head><link rel="stylesheet" href="/_astro/Layout.fakehash.css"></head><body>ok${bodyExtra}</body></html>`,
        { status: 200, headers: { ...baseHeaders, ...overrideHeaders } },
      );
    }) as typeof fetch;
  }

  const ok = await checkHeaders({ request: makeMock() });
  expect(ok.errors).toEqual([]);
  expect(ok.checked).toBe(3);

  // Wildcard Permissions-Policy must be rejected
  const badPerm = await checkHeaders({
    request: makeMock({ 'Permissions-Policy': 'camera=*, geolocation=(), microphone=()' }),
  });
  expect(badPerm.errors.some((e) => e.includes('Permissions-Policy'))).toBe(true);

  // Wildcard script-src must be rejected
  const badScriptCsp = await checkHeaders({
    request: makeMock({
      'Content-Security-Policy': baseHeaders['Content-Security-Policy'].replace(
        "script-src 'self' 'unsafe-inline' 'wasm-unsafe-eval' https://www.googletagmanager.com",
        'script-src *',
      ),
    }),
  });
  expect(badScriptCsp.errors.some((e) => e.includes('Content-Security-Policy'))).toBe(true);

  // Extra token in frame-ancestors must be rejected
  const badFrameCsp = await checkHeaders({
    request: makeMock({
      'Content-Security-Policy': baseHeaders['Content-Security-Policy'].replace(
        "frame-ancestors 'none'",
        "frame-ancestors 'none' *",
      ),
    }),
  });
  expect(badFrameCsp.errors.some((e) => e.includes('frame-ancestors'))).toBe(true);

  // no-store on hashed assets must be rejected even when max-age is 1 year
  const badCache = await checkHeaders({
    request: makeMock({}, 'no-store, max-age=31536000'),
  });
  expect(badCache.errors.some((e) => e.includes('Cache-Control incompatível'))).toBe(true);

  const mutable = await checkHeaders({ request: makeMock({}, 'public, max-age=31536000') });
  expect(mutable.errors.some((e) => e.includes('sem immutable'))).toBe(true);

  // Stray Cloudflare Web Analytics beacon must be rejected
  const badBeacon = await checkHeaders({
    request: makeMock(
      {},
      'public, max-age=31536000, immutable',
      '<script src="https://static.cloudflareinsights.com/beacon.min.js"></script>',
    ),
  });
  expect(badBeacon.errors.some((e) => e.includes('Cloudflare Web Analytics'))).toBe(true);
});

test('the publication uses the same revision and PDF timestamps as the source checkout', () => {
  const html = readFileSync('dist/index.html', 'utf8');
  expect(extractTags(html).revision).toBe(revision ?? null);
  if (!creationDate) return; // An archive without SOURCE_DATE_EPOCH has no commit timestamp.
  const stamp = creationDate.toISOString().slice(0, 19).replace(/\D/g, '');
  for (const lang of ['en', 'pt']) {
    const pdf = readFileSync(`dist/cv/francisco-knebel-${lang}.pdf`, 'latin1');
    expect(pdf).toContain(`(D:${stamp}Z)`);
  }
});

test('verificar:publicacao rejects changes to OG cards, HTML, scripts, build revision and CVs', async ({
  baseURL,
}) => {
  const result = await checkPublication({ base: baseURL!, skipHttps: true });
  expect(result.errors).toEqual([]);
  expect(result.checked).toBeGreaterThan(40);

  const homeOgBytes = readFileSync('dist/og-image.png');
  const tamperedFetch = (async (input: string | URL, init?: RequestInit) => {
    const url = new URL(input);
    if (url.pathname === '/og/projects.png') {
      return new Response(new Uint8Array(homeOgBytes), {
        status: 200,
        headers: { 'content-type': 'image/png' },
      });
    }
    if (url.pathname === '/cv/francisco-knebel-pt.pdf') {
      return new Response(new Uint8Array(readFileSync('dist/cv/francisco-knebel-en.pdf')));
    }
    const response = await fetch(input, init);
    if (url.pathname === '/cv/') {
      const html = (await response.text()).replace(
        '</head>',
        '<meta name="build-revision" content="stale"></head>',
      );
      return new Response(html, { status: response.status, headers: response.headers });
    }
    if (url.pathname === '/') {
      const html = (await response.text())
        .replace(/Francisco<br[^>]*>/, 'Altered<br>')
        .replace(
          '</body>',
          '<script src="https://static.cloudflareinsights.com/beacon.min.js"></script></body>',
        );
      return new Response(html, { status: response.status, headers: response.headers });
    }
    if (url.pathname === '/pt/') {
      const html = (await response.text()).replace(/Francisco<br[^>]*>/, 'Alterado<br>');
      return new Response(html, { status: response.status, headers: response.headers });
    }
    if (url.pathname === '/projects/' || url.pathname === '/pt/projects/') {
      const html = await response.text();
      const changed =
        url.pathname === '/projects/'
          ? html.replace('</nav>', '<a href="/stale/">Stale</a></nav>')
          : html.replace(
              'href="mailto:contato@franciscoknebel.com"',
              'href="mailto:stale@example.org"',
            );
      return new Response(changed, { status: response.status, headers: response.headers });
    }
    return response;
  }) as typeof fetch;

  const tampered = await checkPublication({
    base: baseURL!,
    request: tamperedFetch,
    skipHttps: true,
  });
  expect(tampered.errors.some((e) => e.includes('/og/projects.png'))).toBe(true);
  expect(tampered.errors.some((e) => e.includes('Cloudflare Web Analytics'))).toBe(true);
  for (const route of ['/pt/', '/projects/', '/pt/projects/']) {
    const url = new URL(route, baseURL).href;
    expect(
      tampered.errors.some((e) => e.startsWith(url + ' - ') && e.includes('bodyHash')),
      route,
    ).toBe(true);
  }
  expect(tampered.errors.some((e) => e.includes('revision'))).toBe(true);
  expect(tampered.errors.some((e) => e.includes('PDF diferente'))).toBe(true);
});

test('cloudflare edge rules and robots.txt AI crawler policy are well-formed', () => {
  const httpsRule = JSON.parse(readFileSync('infra/cloudflare/https.json', 'utf8'));
  const headersRule = JSON.parse(readFileSync('infra/cloudflare/headers.json', 'utf8'));
  const cacheRule = JSON.parse(readFileSync('infra/cloudflare/cache.json', 'utf8'));
  const assetHeaders = JSON.parse(readFileSync('infra/cloudflare/asset-headers.json', 'utf8'));

  expect(httpsRule.action_parameters.from_value.preserve_query_string).toBe(true);
  expect(httpsRule.action_parameters.from_value.status_code).toBe(301);
  expect(Object.keys(headersRule.action_parameters.headers)).toHaveLength(6);
  expect(cacheRule.action_parameters.edge_ttl.default).toBe(31_536_000);
  expect(cacheRule.action_parameters.browser_ttl.default).toBe(31_536_000);
  expect(assetHeaders.expression).toContain('http.response.code in {200 206 304}');
  expect(assetHeaders.action_parameters.headers['Cache-Control'].value).toBe(
    'public, max-age=31536000, immutable',
  );

  const robots = readFileSync('dist/robots.txt', 'utf8');
  expect(robots).toContain('User-agent: GPTBot\nDisallow: /');
  expect(robots).toContain('User-agent: ClaudeBot\nDisallow: /');
  expect(robots).toContain('User-agent: Google-Extended\nDisallow: /');
  expect(robots).toContain('User-agent: OAI-SearchBot\nAllow: /');
  expect(robots).toContain('User-agent: PerplexityBot\nAllow: /');
  expect(robots).toContain('User-agent: Claude-SearchBot\nAllow: /');

  // Verify RFC 9309 group separation even without blank lines between groups
  const tightRobots = parseRobotsRules(
    'User-agent: GPTBot\nDisallow: /\nUser-agent: Googlebot\nAllow: /',
  );
  expect(isAllowedByRobots(tightRobots, 'GPTBot', '/')).toBe(false);
  expect(isAllowedByRobots(tightRobots, 'Googlebot', '/')).toBe(true);
});
