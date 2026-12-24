import { readFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import config from '../astro.config.mjs';

const site = new URL(config.site);
const policyFile = JSON.parse(
  readFileSync(new URL('../infra/cloudflare/headers.json', import.meta.url), 'utf8'),
);
const expectedPolicy = policyFile.action_parameters.headers;

export function parseCsp(value) {
  const directives = new Map();
  for (const part of value.split(';')) {
    const tokens = part.trim().split(/\s+/).filter(Boolean);
    if (!tokens.length) continue;
    const name = tokens[0].toLowerCase();
    directives.set(name, new Set(tokens.slice(1)));
  }
  return directives;
}

export function parsePermissionsPolicy(value) {
  const features = new Map();
  for (const part of value.split(',')) {
    const trimmed = part.trim();
    if (!trimmed) continue;
    const eq = trimmed.indexOf('=');
    if (eq === -1) continue;
    const feature = trimmed.slice(0, eq).trim().toLowerCase();
    const allowlist = trimmed.slice(eq + 1).trim();
    features.set(feature, allowlist);
  }
  return features;
}

function verifyCsp(actualValue, expectedValue) {
  const actual = parseCsp(actualValue);
  const expected = parseCsp(expectedValue);
  const issues = [];

  for (const [directive, expectedTokens] of expected.entries()) {
    const actualTokens = actual.get(directive);
    if (!actualTokens) {
      issues.push(`diretiva ausente: ${directive}`);
      continue;
    }
    for (const token of actualTokens) {
      if (!expectedTokens.has(token)) {
        issues.push(`token não permitido em ${directive}: ${token}`);
      }
    }
    for (const token of expectedTokens) {
      if (!actualTokens.has(token)) {
        issues.push(`token obrigatório ausente em ${directive}: ${token}`);
      }
    }
  }

  for (const directive of actual.keys()) {
    if (!expected.has(directive)) {
      issues.push(`diretiva não versionada: ${directive}`);
    }
  }

  return issues;
}

/**
 * @param {{ request?: typeof fetch; base?: string | URL }} [options]
 */
export async function checkHeaders({ request = fetch, base = site } = {}) {
  const targetSite = new URL(base);
  const errors = [];
  let checked = 0;
  let assetPath;

  const expectedPermissions = parsePermissionsPolicy(expectedPolicy['Permissions-Policy'].value);
  const expectedCsp = expectedPolicy['Content-Security-Policy'].value;

  async function inspect(routePath, verify) {
    const url = new URL(routePath, targetSite).href;
    checked++;
    try {
      const response = await request(url, {
        redirect: 'manual',
        signal: AbortSignal.timeout(10_000),
      });
      if (response.status !== 200) {
        await response.body?.cancel();
        throw new Error(`HTTP ${response.status}, esperado 200`);
      }
      await verify(response);
    } catch (error) {
      errors.push(`${url} - ${error instanceof Error ? error.message : String(error)}`);
    }
  }

  for (const routePath of ['/', '/pt/']) {
    await inspect(routePath, async (response) => {
      const h = (name) => response.headers.get(name)?.trim() ?? '';
      const hsts = h('strict-transport-security').match(/max-age=(\d+)/i);
      if (!hsts || Number(hsts[1]) < 31_536_000) {
        throw new Error('Strict-Transport-Security ausente ou menor que 1 ano');
      }
      if (h('x-content-type-options').toLowerCase() !== 'nosniff') {
        throw new Error('X-Content-Type-Options diferente de nosniff');
      }
      if (h('referrer-policy').toLowerCase() !== 'strict-origin-when-cross-origin') {
        throw new Error('Referrer-Policy diferente de strict-origin-when-cross-origin');
      }
      if (h('x-frame-options').toUpperCase() !== 'DENY') {
        throw new Error('X-Frame-Options diferente de DENY');
      }

      const permissions = parsePermissionsPolicy(h('permissions-policy'));
      for (const [feature, expectedVal] of expectedPermissions.entries()) {
        if (permissions.get(feature) !== expectedVal) {
          throw new Error(
            `Permissions-Policy divergente para ${feature} (${permissions.get(feature) ?? 'ausente'}, esperado ${expectedVal})`,
          );
        }
      }

      const cspIssues = verifyCsp(h('content-security-policy'), expectedCsp);
      if (cspIssues.length) {
        throw new Error(`Content-Security-Policy divergente: ${cspIssues.join('; ')}`);
      }

      const html = await response.text();
      if (!assetPath) {
        // Extract a real hashed /_astro/ asset directly from live HTML without depending on dist/.
        const match = html.match(/(?:href|src)="(\/_astro\/[^"]+\.(?:css|js|woff2))"/);
        if (match) assetPath = match[1];
      }
      if (/cloudflareinsights\.com/i.test(html)) {
        throw new Error(
          'Cloudflare Web Analytics injetado no HTML fora da política de consentimento',
        );
      }
      if (/email-protection|__cf_email__|data-cfemail/i.test(html)) {
        throw new Error('Ofuscação de e-mail do Cloudflare detectada no HTML publicado');
      }
    });
  }

  if (!assetPath) {
    errors.push(
      `${new URL('/', targetSite).href} - nenhum arquivo /_astro/ encontrado no HTML para conferir cache`,
    );
  } else {
    await inspect(assetPath, async (response) => {
      await response.body?.cancel();
      const cache = response.headers.get('cache-control') ?? '';
      if (/\b(no-store|no-cache|private|must-revalidate)\b/i.test(cache)) {
        throw new Error(`Cache-Control incompatível com ativo imutável (${cache})`);
      }
      const directives = cache
        .toLowerCase()
        .split(',')
        .map((part) => part.trim());
      const ages = directives.filter((part) => part.startsWith('max-age='));
      if (
        ages.length !== 1 ||
        !/^max-age=\d+$/.test(ages[0]) ||
        Number(ages[0].slice(8)) < 31_536_000
      ) {
        throw new Error(`Cache-Control curto para arquivo com hash (${cache || 'ausente'})`);
      }
      if (!directives.includes('immutable')) {
        throw new Error(`Cache-Control sem immutable para arquivo com hash (${cache})`);
      }
    });
  }

  return { checked, errors };
}

if (fileURLToPath(import.meta.url) === path.resolve(process.argv[1] ?? '')) {
  const { checked, errors } = await checkHeaders();
  console.log(`${checked} verificações de cabeçalhos e cache, ${errors.length} divergências.`);
  for (const message of errors) console.error(message);
  if (errors.length) process.exitCode = 1;
}
