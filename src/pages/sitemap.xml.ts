import type { APIRoute } from 'astro';
import { getCollection } from 'astro:content';
import { indexableRoutes, locales } from '../lib/routes';

function escapeXml(value: string): string {
  return value
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;')
    .replaceAll("'", '&apos;');
}

export const GET: APIRoute = async ({ site }) => {
  const base = site!;
  const entries = await getCollection('studies');
  const slugs = [
    ...new Set(
      entries
        .filter((entry) => entry.id.startsWith('en/'))
        .map((entry) => entry.id.slice('en/'.length)),
    ),
  ];

  const routes = indexableRoutes(slugs);
  const urls: string[] = [];

  for (const route of routes) {
    const enUrl = new URL(route.paths.en, base).href;
    const ptUrl = new URL(route.paths.pt, base).href;
    const alternates = [
      `<xhtml:link rel="alternate" hreflang="${locales.en}" href="${escapeXml(enUrl)}"/>`,
      `<xhtml:link rel="alternate" hreflang="${locales.pt}" href="${escapeXml(ptUrl)}"/>`,
      `<xhtml:link rel="alternate" hreflang="x-default" href="${escapeXml(enUrl)}"/>`,
    ].join('');

    for (const loc of [enUrl, ptUrl]) {
      urls.push(`<url><loc>${escapeXml(loc)}</loc>${alternates}</url>`);
    }
  }

  const xml = `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9" xmlns:xhtml="http://www.w3.org/1999/xhtml">\n${urls.join('\n')}\n</urlset>\n`;

  return new Response(xml, {
    headers: { 'Content-Type': 'application/xml; charset=utf-8' },
  });
};
