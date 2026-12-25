import path from 'node:path';
import { fileURLToPath } from 'node:url';
import config from '../astro.config.mjs';

const site = new URL(config.site);
const testPaths = [
  '/',
  '/pt/?utm_source=linkedin&utm_medium=social&utm_campaign=portfolio',
  '/cv/?utm_source=github&utm_medium=profile&utm_campaign=cv&ref=a%2Fb',
];

// Check all four variants independently without following untrusted Location targets.
/**
 * @param {{ request?: typeof fetch; base?: string | URL }} [options]
 */
export async function checkHttps({ request = fetch, base = site } = {}) {
  const targetSite = new URL(base);
  const errors = [];
  let checked = 0;

  for (const path of testPaths) {
    const canonical = new URL(path, targetSite).href;
    const http = `http://${targetSite.host}${path}`;
    const www = `https://www.${targetSite.host}${path}`;
    const both = `http://www.${targetSite.host}${path}`;

    for (const url of [canonical, http, www, both]) {
      checked++;
      try {
        const response = await request(url, {
          redirect: 'manual',
          signal: AbortSignal.timeout(10_000),
        });
        await response.body?.cancel();
        if (url === canonical) {
          if (response.status !== 200) throw new Error(`HTTP ${response.status}, esperado 200`);
          continue;
        }
        if (response.status !== 301 && response.status !== 308) {
          throw new Error(`HTTP ${response.status}, esperado 301 ou 308`);
        }
        const location = response.headers.get('location');
        if (!location) throw new Error('cabeçalho Location ausente');
        const resolved = new URL(location, url).href;
        if (resolved !== canonical) {
          throw new Error(`redirecionou para ${resolved}, esperado ${canonical}`);
        }
      } catch (error) {
        errors.push(`${url} - ${error instanceof Error ? error.message : String(error)}`);
      }
    }
  }

  return { checked, errors };
}

if (fileURLToPath(import.meta.url) === path.resolve(process.argv[1] ?? '')) {
  const { checked, errors } = await checkHttps();
  console.log(
    `${checked} verificações de HTTPS e redirecionamento, ${errors.length} divergências.`,
  );
  for (const message of errors) console.error(message);
  if (errors.length) process.exitCode = 1;
}
