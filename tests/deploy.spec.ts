import { expect, test } from '@playwright/test';
import { globSync } from 'node:fs';
import { verifySite } from '../scripts/verify-production.mjs';

test('the deployment check accepts every published page and the local artifacts', async ({
  baseURL,
}) => {
  const count = await verifySite(baseURL!, process.env.BUILD_REVISION);
  expect(count).toBe(globSync('**/index.html', { cwd: 'dist' }).length);
});

test('the deployment check rejects the wrong revision before checking assets', async ({
  baseURL,
}) => {
  const seen: string[] = [];
  const request = async (input: URL) => {
    seen.push(input.pathname);
    return fetch(input);
  };
  const stale = '0'.repeat(40);
  await expect(verifySite(baseURL!, stale, request)).rejects.toThrow('Expected revision ' + stale);
  expect(seen).toEqual(['/']);
});

test('an HTML fallback at a download URL cannot pass the deployment check', async ({ baseURL }) => {
  const request = async (input: URL) =>
    input.pathname.endsWith('-pt.pdf') ? new Response('<html>Missing file</html>') : fetch(input);
  await expect(verifySite(baseURL!, process.env.BUILD_REVISION, request)).rejects.toThrow(
    'Invalid CV for pt',
  );
});
