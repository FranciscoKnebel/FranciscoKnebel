import { readFile } from 'node:fs/promises';
import type { APIRoute } from 'astro';

// Keep the public URL stable and share the same history file with the GitHub README.
export const GET: APIRoute = async () =>
  new Response(await readFile('metrics.plugin.calendar.svg', 'utf8'), {
    headers: { 'Content-Type': 'image/svg+xml' },
  });
