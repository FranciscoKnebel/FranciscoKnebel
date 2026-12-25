import type { APIRoute } from 'astro';
import { homeCardSvg, iconSvg, renderPng } from '../lib/og';
import type { Lang } from '../types';

const icons = {
  'favicon-32': 32,
  'favicon-96': 96,
  'apple-touch-icon': 180,
  'icon-192': 192,
  'icon-512': 512,
};

export function getStaticPaths() {
  return [
    { params: { image: 'og-image' }, props: { lang: 'en' as Lang } },
    { params: { image: 'og-image.pt' }, props: { lang: 'pt' as Lang } },
    ...Object.entries(icons).map(([image, size]) => ({ params: { image }, props: { size } })),
  ];
}

export const GET: APIRoute = async ({ props }) => {
  const svg = props.size ? iconSvg(props.size) : homeCardSvg(props.lang);
  const png = await renderPng(svg);
  return new Response(new Uint8Array(png), { headers: { 'Content-Type': 'image/png' } });
};
