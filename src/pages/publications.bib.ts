import type { APIRoute } from 'astro';
import { bibliography } from '../lib/publications';

export const GET: APIRoute = () =>
  new Response(bibliography.map((b) => b.entry).join('\n\n') + '\n', {
    headers: { 'Content-Type': 'application/x-bibtex; charset=utf-8' },
  });
