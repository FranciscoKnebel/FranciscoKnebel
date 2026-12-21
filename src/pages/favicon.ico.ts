import type { APIRoute } from 'astro';
import { renderFaviconIco } from '../lib/og';

export const GET: APIRoute = async () => {
  const ico = await renderFaviconIco();
  return new Response(new Uint8Array(ico), {
    headers: { 'Content-Type': 'image/x-icon' },
  });
};
