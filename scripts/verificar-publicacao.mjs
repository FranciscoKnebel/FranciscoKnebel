import { createHash } from 'node:crypto';
import { existsSync, globSync, readFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import sharp from 'sharp';
import config from '../astro.config.mjs';
import { checkHttps } from './verificar-https.mjs';

const defaultSite = new URL(config.site);

const contentTypes = {
  css: ['text/css'],
  js: ['text/javascript', 'application/javascript'],
  svg: ['image/svg+xml'],
  woff2: ['font/woff2'],
};

function sha256(value) {
  return createHash('sha256').update(value).digest('hex');
}

function decodeEntities(value) {
  return value
    .replaceAll('&amp;', '&')
    .replaceAll('&lt;', '<')
    .replaceAll('&gt;', '>')
    .replaceAll('&quot;', '"')
    .replaceAll('&#39;', "'");
}

function parseTagAttrs(tagText) {
  const attrs = {};
  for (const match of tagText.matchAll(
    /([a-zA-Z0-9:-]+)(?:\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s>]+)))?/g,
  )) {
    const [, name, dq, sq, bare] = match;
    attrs[name.toLowerCase()] = decodeEntities(dq ?? sq ?? bare ?? '');
  }
  return attrs;
}

export function extractTags(html) {
  const title = decodeEntities(html.match(/<title>([^<]*)<\/title>/i)?.[1] ?? '');
  let canonical = null;
  let manifest = null;
  let robots = null;
  let revision = null;
  const alternates = [];
  const meta = {};

  for (const [tag] of html.matchAll(/<link\b[^>]*>/gi)) {
    const attrs = parseTagAttrs(tag.slice(5, -1));
    const rel = (attrs.rel ?? '').toLowerCase();
    if (rel === 'canonical' && attrs.href) canonical = attrs.href;
    if (rel === 'manifest' && attrs.href) manifest = attrs.href;
    if (rel === 'alternate' && attrs.hreflang && attrs.href) {
      alternates.push(`${attrs.hreflang}:${attrs.href}`);
    }
  }
  alternates.sort();

  const wantedMeta = new Set([
    'og:title',
    'og:description',
    'og:image',
    'og:url',
    'og:locale',
    'twitter:image',
  ]);
  for (const [tag] of html.matchAll(/<meta\b[^>]*>/gi)) {
    const attrs = parseTagAttrs(tag.slice(5, -1));
    const key = (attrs.property ?? attrs.name ?? '').toLowerCase();
    if (key === 'robots' && attrs.content) robots = attrs.content;
    if (key === 'build-revision' && attrs.content) revision = attrs.content;
    if (wantedMeta.has(key) && attrs.content !== undefined) {
      meta[key] = attrs.content;
    }
  }

  const jsonLd = [];
  const scripts = [];
  for (const match of html.matchAll(/<script\b([^>]*)>([\s\S]*?)<\/script>/gi)) {
    const attrs = parseTagAttrs(match[1]);
    const body = match[2].trim();
    if ((attrs.type ?? '').toLowerCase() === 'application/ld+json') {
      jsonLd.push(body);
    } else {
      scripts.push(attrs.src ? `src:${attrs.src}` : `inline:${sha256(body)}`);
    }
  }

  // Navigation, contact links and the optional GA4 configuration live outside main.
  const body = html.match(/<body\b[\s\S]*<\/body>/i)?.[0];
  const bodyHash = body ? sha256(body) : null;

  const assets = [
    ...new Set(
      [...html.matchAll(/(?:href|src|srcset)=["'](\/_astro\/[^"'\s]+)["']/gi)].map(
        ([, href]) => href,
      ),
    ),
  ].sort();

  return {
    title,
    canonical,
    manifest,
    robots,
    revision,
    alternates,
    meta,
    jsonLd,
    scripts,
    bodyHash,
    assets,
  };
}

export function parseRobotsRules(text) {
  const blocks = new Map();
  let current = [];
  let sawRule = false;

  for (const rawLine of text.split(/\r?\n/)) {
    const line = rawLine.replace(/#.*/, '').trim();
    if (!line) {
      current = [];
      sawRule = false;
      continue;
    }
    const colon = line.indexOf(':');
    if (colon === -1) continue;
    const key = line.slice(0, colon).trim().toLowerCase();
    const val = line.slice(colon + 1).trim();
    if (key === 'user-agent') {
      if (sawRule) {
        current = [];
        sawRule = false;
      }
      const agent = val.toLowerCase();
      if (!blocks.has(agent)) blocks.set(agent, []);
      current.push(agent);
    } else if (key === 'allow' || key === 'disallow') {
      sawRule = true;
      for (const agent of current) {
        blocks.get(agent).push({ directive: key, path: val });
      }
    }
  }
  return blocks;
}

function robotsRuleMatches(pattern, targetPath) {
  if (!pattern) return false;
  const escaped = pattern
    .replace(/[.+?^${}()|[\]\\]/g, '\\$&')
    .replaceAll('\\$', '$')
    .replaceAll('*', '.*');
  const endAnchored = escaped.endsWith('$');
  const regex = new RegExp(`^${endAnchored ? escaped : escaped}`);
  return regex.test(targetPath);
}

export function isAllowedByRobots(blocks, agentName, targetPath = '/') {
  const rules = blocks.get(agentName.toLowerCase()) ?? blocks.get('*') ?? [];
  let best = null;
  for (const rule of rules) {
    if (!rule.path) continue;
    if (!robotsRuleMatches(rule.path, targetPath)) continue;
    if (
      !best ||
      rule.path.length > best.path.length ||
      (rule.path.length === best.path.length && rule.directive === 'allow')
    ) {
      best = rule;
    }
  }
  return best ? best.directive !== 'disallow' : true;
}

/**
 * @param {{ directory?: string; base?: string | URL; request?: typeof fetch; skipHttps?: boolean }} [options]
 */
export async function checkPublication({
  directory = 'dist',
  base = defaultSite,
  request = fetch,
  skipHttps = false,
} = {}) {
  const site = new URL(base);
  const canonicalOrigin = defaultSite.origin;
  const errors = [];
  let checked = 0;

  if (!existsSync(path.join(directory, 'index.html'))) {
    throw new Error(`Build local não encontrado em ${directory}/ (execute npm run build antes).`);
  }

  const localText = (rel) => readFileSync(path.join(directory, rel), 'utf8');
  const localBytes = (rel) => readFileSync(path.join(directory, rel));
  const htmlFiles = globSync('**/index.html', { cwd: directory }).sort();
  const assets = new Set(globSync('_astro/*', { cwd: directory }).map((file) => '/' + file));
  const ogImages = new Set();

  async function check(url, verify) {
    checked++;
    try {
      const response = await request(url, {
        redirect: 'manual',
        signal: AbortSignal.timeout(12_000),
      });
      await verify(response);
    } catch (error) {
      errors.push(`${url} - ${error instanceof Error ? error.message : String(error)}`);
    }
  }

  function requireStatus(response, expected) {
    if (response.status !== expected) {
      throw new Error(`HTTP ${response.status}, esperado ${expected}`);
    }
  }

  // 1. robots.txt (allows search & AI search/citation, blocks AI training crawlers, lists sitemap.xml)
  await check(new URL('/robots.txt', site).href, async (response) => {
    requireStatus(response, 200);
    const body = await response.text();
    if (!body.includes(`Sitemap: ${canonicalOrigin}/sitemap.xml`)) {
      throw new Error('Sitemap /sitemap.xml ausente em robots.txt');
    }
    const rules = parseRobotsRules(body);
    for (const agent of [
      'Googlebot',
      'bingbot',
      'OAI-SearchBot',
      'PerplexityBot',
      'Claude-SearchBot',
    ]) {
      for (const samplePath of ['/', '/pt/', '/projects/', '/publications/', '/cv/', '/llms.txt']) {
        if (!isAllowedByRobots(rules, agent, samplePath)) {
          throw new Error(`${agent} bloqueado para ${samplePath} em robots.txt`);
        }
      }
    }
    for (const trainingBot of ['GPTBot', 'ClaudeBot', 'Google-Extended', 'CCBot', 'Bytespider']) {
      if (isAllowedByRobots(rules, trainingBot, '/')) {
        throw new Error(`${trainingBot} não está bloqueado em robots.txt`);
      }
    }
  });

  // 2. Exact parity for XML/text/manifest/bibliography files
  for (const extra of [
    'sitemap.xml',
    'sitemap-index.xml',
    'site.webmanifest',
    'llms.txt',
    'publications.bib',
  ]) {
    await check(new URL('/' + extra, site).href, async (response) => {
      requireStatus(response, 200);
      const actual = await response.text();
      if (actual.trim() !== localText(extra).trim()) {
        throw new Error('conteúdo diferente do build local');
      }
    });
  }

  // 3. Every HTML route + real 404 (metadata, scripts, body content, no stray beacons)
  for (const file of [...htmlFiles, '404.html']) {
    const is404 = file === '404.html';
    const routePath = is404
      ? '/pagina-inexistente-de-teste/'
      : '/' + file.replace(/index\.html$/, '');
    const expected = extractTags(localText(file));
    if (!is404 && !expected.robots) {
      if (!expected.canonical || !expected.meta['og:image']) {
        errors.push(`${routePath} - metadados canônicos ou og:image ausentes no build local`);
      }
    }
    if (expected.meta['og:image']) ogImages.add(expected.meta['og:image']);
    for (const asset of expected.assets) assets.add(asset);

    await check(new URL(routePath, site).href, async (response) => {
      requireStatus(response, is404 ? 404 : 200);
      if (
        !is404 &&
        !expected.robots &&
        /\b(noindex|none)\b/i.test(response.headers.get('x-robots-tag') ?? '')
      ) {
        throw new Error('indexação bloqueada por X-Robots-Tag');
      }
      const html = await response.text();
      if (/cloudflareinsights\.com/i.test(html)) {
        throw new Error('Cloudflare Web Analytics injetado no HTML publicado');
      }
      if (/email-protection|__cf_email__|data-cfemail/i.test(html)) {
        throw new Error('Ofuscação de e-mail do Cloudflare detectada no HTML publicado');
      }
      const actual = extractTags(html);
      const keys = Object.keys(expected);
      const diffs = keys.filter(
        (key) => JSON.stringify(actual[key]) !== JSON.stringify(expected[key]),
      );
      if (diffs.length) throw new Error('diferenças em ' + diffs.join(', '));
    });
  }

  // 4. Every hashed /_astro/ asset built in dist/_astro/ (CSS, JS chunks, WOFF2 fonts, SVGs)
  for (const asset of [...assets].sort()) {
    const ext = asset.split('.').at(-1);
    const allowed = contentTypes[ext];
    if (!asset.startsWith('/_astro/') || !allowed) {
      errors.push(`${asset} - ativo /_astro/ com extensão não reconhecida`);
      continue;
    }
    await check(new URL(asset, site).href, async (response) => {
      requireStatus(response, 200);
      const type = response.headers.get('content-type')?.split(';')[0].trim().toLowerCase();
      if (!allowed.includes(type)) {
        throw new Error(`Content-Type ${type}, esperado ${allowed.join(' ou ')}`);
      }
      const actual = Buffer.from(await response.arrayBuffer());
      if (!localBytes(asset.slice(1)).equals(actual)) {
        throw new Error('bytes diferentes do build local');
      }
    });
  }

  // 5. Icons & per-page OG images (1200x630 PNG with decoded pixel parity)
  for (const icon of [
    '/favicon.ico',
    '/favicon.svg',
    '/favicon-32.png',
    '/favicon-96.png',
    '/apple-touch-icon.png',
    '/icon-192.png',
    '/icon-512.png',
  ]) {
    await check(new URL(icon, site).href, async (response) => {
      requireStatus(response, 200);
      const actual = Buffer.from(await response.arrayBuffer());
      if (!localBytes(icon.slice(1)).equals(actual)) {
        throw new Error('ícone diferente do build local');
      }
    });
  }

  for (const imageUrl of ogImages) {
    const parsed = new URL(imageUrl);
    if (parsed.origin !== canonicalOrigin) {
      errors.push(`${imageUrl} - imagem OG fora do domínio canônico`);
      continue;
    }
    const targetUrl = new URL(parsed.pathname, site).href;
    const expectedBuf = localBytes(parsed.pathname.slice(1));
    const expectedMeta = await sharp(expectedBuf).metadata();
    const expectedPixels = await sharp(expectedBuf).ensureAlpha().raw().toBuffer();

    await check(targetUrl, async (response) => {
      requireStatus(response, 200);
      const mime = response.headers.get('content-type')?.split(';')[0].trim().toLowerCase();
      if (mime !== `image/${expectedMeta.format}`) {
        throw new Error(`Content-Type ${mime}, esperado image/${expectedMeta.format}`);
      }
      const actualBuf = Buffer.from(await response.arrayBuffer());
      const actualMeta = await sharp(actualBuf).metadata();
      if (
        actualMeta.width !== expectedMeta.width ||
        actualMeta.height !== expectedMeta.height ||
        actualMeta.format !== expectedMeta.format
      ) {
        throw new Error('dimensões ou formato diferentes do build local');
      }
      const actualPixels = await sharp(actualBuf).ensureAlpha().raw().toBuffer();
      if (!expectedPixels.equals(actualPixels)) {
        throw new Error('conteúdo visual da imagem OG diferente do build local');
      }
    });
  }

  // 6. CV PDFs (exact parity with dist/) and Pagefind search index files
  for (const lang of ['en', 'pt']) {
    const pdfPath = `/cv/francisco-knebel-${lang}.pdf`;
    await check(new URL(pdfPath, site).href, async (response) => {
      requireStatus(response, 200);
      const bytes = Buffer.from(await response.arrayBuffer());
      if (bytes.subarray(0, 5).toString() !== '%PDF-' || !bytes.subarray(-24).includes('%%EOF')) {
        throw new Error('PDF inválido');
      }
      if (!localBytes(pdfPath.slice(1)).equals(bytes)) {
        throw new Error('PDF diferente do build local');
      }
    });
  }

  await check(new URL('/pagefind/pagefind-entry.json', site).href, async (response) => {
    requireStatus(response, 200);
    const data = await response.json();
    if (!data?.languages?.en?.hash || !data?.languages?.pt?.hash) {
      throw new Error('índice Pagefind incompleto');
    }
    for (const lang of ['en', 'pt']) {
      const metaPath = `/pagefind/pagefind.${data.languages[lang].hash}.pf_meta`;
      await check(new URL(metaPath, site).href, async (metaResponse) => {
        requireStatus(metaResponse, 200);
        const metaBytes = Buffer.from(await metaResponse.arrayBuffer());
        if (!metaBytes.byteLength) throw new Error('índice Pagefind vazio');
      });
    }
  });

  if (skipHttps) return { checked, errors };
  const https = await checkHttps({ request, base: site });
  return { checked: checked + https.checked, errors: [...errors, ...https.errors] };
}

if (fileURLToPath(import.meta.url) === path.resolve(process.argv[1] ?? '')) {
  const skipHttps = process.argv.includes('--skip-https');
  const base = process.env.PUBLIC_SITE_URL || defaultSite.href;
  const { checked, errors } = await checkPublication({ base, skipHttps });
  console.log(`${checked} verificações de publicação, ${errors.length} divergências.`);
  for (const message of errors) console.error(message);
  if (errors.length) process.exitCode = 1;
}
