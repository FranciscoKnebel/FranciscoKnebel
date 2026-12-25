import { readFileSync } from 'node:fs';
import { setTimeout as delay } from 'node:timers/promises';

const origin =
  'https://' + readFileSync(new URL('../public/CNAME', import.meta.url), 'utf8').trim();
const language = (path) => (path.startsWith('/pt/') ? 'pt' : 'en');
const searches = ['/search/', '/pt/search/'];

/**
 * @param {string} base
 * @param {string | undefined} revision Optional for an untagged local build.
 * @param {(url: URL, options: RequestInit) => Promise<Response>} [request]
 */
export async function verifySite(base, revision, request = fetch) {
  async function get(path) {
    const url = new URL(path, base);
    if (url.origin !== new URL(base).origin) throw new Error('Unexpected origin for ' + path);
    if (revision) url.searchParams.set('revision', revision);
    const response = await request(url, {
      signal: AbortSignal.timeout(12_000),
      redirect: 'error',
      cache: 'no-store',
    });
    if (!response.ok) throw new Error(path + ' returned HTTP ' + response.status);
    return response;
  }

  async function checkPage(path) {
    const html = await (await get(path)).text();
    if (
      !html.includes('<html lang="' + language(path) + '"') ||
      !html.includes('<main id="main"')
    ) {
      throw new Error('Unexpected content or language on ' + path);
    }
    if (revision && !html.includes('name="build-revision" content="' + revision + '"')) {
      throw new Error('Expected revision ' + revision + ' on ' + path);
    }
    const marker = searches.includes(path)
      ? 'name="robots" content="noindex"'
      : 'rel="canonical" href="' + origin + path + '"';
    if (!html.includes(marker)) throw new Error('Incorrect page metadata on ' + path);
  }

  // Reject an old release before downloading the rest of the site.
  await checkPage('/');
  const index = await (await get('/sitemap-index.xml')).text();
  if (!index.includes('<loc>' + origin + '/sitemap.xml</loc>'))
    throw new Error('Invalid sitemap index');
  const sitemap = await (await get('/sitemap.xml')).text();
  const paths = [...sitemap.matchAll(/<loc>([^<]+)<\/loc>/g)].map(([, href]) => {
    const url = new URL(href);
    if (url.origin !== origin || !url.pathname.endsWith('/') || searches.includes(url.pathname)) {
      throw new Error('Unexpected sitemap entry ' + href);
    }
    return url.pathname;
  });
  for (const home of ['/', '/pt/']) {
    for (const suffix of [
      '',
      'cv/',
      'publications/',
      'projects/',
      home === '/' ? 'privacy/' : 'privacidade/',
    ]) {
      if (!paths.includes(home + suffix)) throw new Error('Missing sitemap entry ' + home + suffix);
    }
  }
  const pages = [...paths.filter((p) => p !== '/'), ...searches];
  for (let i = 0; i < pages.length; i += 4) {
    await Promise.all(pages.slice(i, i + 4).map(checkPage));
  }

  const { languages } = await (await get('/pagefind/pagefind-entry.json')).json();
  const client = await (await get('/site-search.js')).text();
  if (!client.includes('/pagefind/pagefind.js')) throw new Error('Invalid search client');
  const engine = await (await get('/pagefind/pagefind.js')).text();
  if (!engine.includes('pagefind_version')) throw new Error('Invalid search script');
  for (const lang of ['en', 'pt']) {
    const entry = languages?.[lang];
    if (!entry?.hash || entry.page_count !== paths.filter((p) => language(p) === lang).length) {
      throw new Error('Incomplete search index for ' + lang);
    }
    const meta = await get('/pagefind/pagefind.' + entry.hash + '.pf_meta');
    if (
      meta.headers.get('content-type')?.includes('text/html') ||
      !(await meta.arrayBuffer()).byteLength
    ) {
      throw new Error('Invalid search index for ' + lang);
    }
    const pdf = Buffer.from(
      await (await get('/cv/francisco-knebel-' + lang + '.pdf')).arrayBuffer(),
    );
    if (pdf.subarray(0, 5).toString() !== '%PDF-' || !pdf.subarray(-24).includes('%%EOF')) {
      throw new Error('Invalid CV for ' + lang);
    }
    const image = lang === 'pt' ? '/og-image.pt.png' : '/og-image.png';
    const png = Buffer.from(await (await get(image)).arrayBuffer());
    if (
      png.length < 24 ||
      png.subarray(0, 8).toString('hex') !== '89504e470d0a1a0a' ||
      png.readUInt32BE(16) !== 1200 ||
      png.readUInt32BE(20) !== 630
    ) {
      throw new Error('Invalid sharing image for ' + lang);
    }
  }
  const bib = await (await get('/publications.bib')).text();
  if (!/^@\w+\{/.test(bib)) throw new Error('Invalid bibliography');
  const llms = await (await get('/llms.txt')).text();
  if (!llms.includes('# Francisco Knebel') || !llms.includes('contato@franciscoknebel.com')) {
    throw new Error('Invalid llms.txt');
  }
  const ico = Buffer.from(await (await get('/favicon.ico')).arrayBuffer());
  if (ico.length < 22 || ico.readUInt16LE(0) !== 0 || ico.readUInt16LE(2) !== 1) {
    throw new Error('Invalid favicon.ico');
  }
  const fav96 = Buffer.from(await (await get('/favicon-96.png')).arrayBuffer());
  if (fav96.length < 24 || fav96.readUInt32BE(16) !== 96 || fav96.readUInt32BE(20) !== 96) {
    throw new Error('Invalid favicon-96.png');
  }
  return pages.length + 1;
}

if (import.meta.main) {
  const revision = process.env.EXPECTED_REVISION;
  if (!/^[a-f0-9]{40}$/.test(revision ?? ''))
    throw new Error('EXPECTED_REVISION must be a full commit SHA');
  const base = process.env.PUBLIC_SITE_URL || origin;
  for (let attempt = 1; attempt <= 6; attempt++) {
    try {
      const count = await verifySite(base, revision);
      console.log('Verified ' + count + ' pages and both sets of assets at ' + revision);
      break;
    } catch (error) {
      if (attempt === 6) throw error;
      console.warn(error.message + '. Retrying in 15 seconds.');
      await delay(15_000);
    }
  }
}
