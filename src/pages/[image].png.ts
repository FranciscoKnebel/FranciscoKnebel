import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { openSync } from 'fontkit';
import sharp from 'sharp';
import type { APIRoute } from 'astro';
import twins from '../assets/twins.svg?raw';
import ui from '../data/ui.json';
import type { Lang } from '../types';

const icons = { 'favicon-32': 32, 'apple-touch-icon': 180, 'icon-192': 192, 'icon-512': 512 };
export function getStaticPaths() {
  return [
    { params: { image: 'og-image' }, props: { lang: 'en' } },
    { params: { image: 'og-image.pt' }, props: { lang: 'pt' } },
    ...Object.entries(icons).map(([image, size]) => ({ params: { image }, props: { size } })),
  ];
}

const paper = '#f8f8f5';
const ink = '#191917';
const accent = '#fa4616';

// Outlines use the same local typeface on developer machines and CI runners.
function line(value: string, x: number, y: number, size: number, weight: 400 | 600) {
  const file = '@fontsource/geist/files/geist-latin-' + weight + '-normal.woff';
  const font = openSync(createRequire(import.meta.url).resolve(file));
  if (!('layout' in font)) throw new Error('Expected a single Geist font');
  const { glyphs, positions, advanceWidth } = font.layout(value);
  const scale = Math.min(size / font.unitsPerEm, 540 / advanceWidth);
  let cursor = 0;
  const paths = glyphs.map((glyph, index) => {
    const pos = positions[index];
    const left = cursor + pos.xOffset;
    cursor += pos.xAdvance;
    return `<path transform="translate(${left} ${pos.yOffset})" d="${glyph.path.toSVG()}"/>`;
  });
  return `<g transform="translate(${x} ${y}) scale(${scale} ${-scale})">${paths.join('')}</g>`;
}

function preview(lang: Lang) {
  const butterfly = twins
    .replace('<svg ', '<svg x="633" y="95" width="535" height="445" ')
    .replaceAll('currentColor', ink)
    .replaceAll('var(--accent)', accent)
    .replaceAll('var(--paper)', paper);
  return `<svg xmlns="http://www.w3.org/2000/svg" width="1200" height="630" fill="${ink}">
    <rect width="1200" height="630" fill="${paper}"/>
    <circle cx="86" cy="142" r="8" fill="${accent}"/>
    ${line(ui[lang].hero.role, 107, 150, 27, 400)}
    ${line('Francisco', 70, 287, 114, 600)}
    ${line('Knebel', 70, 401, 114, 600)}
    ${line('franciscoknebel.com', 78, 510, 27, 400)}
    ${butterfly}
  </svg>`;
}

function icon(size: number) {
  const mark = readFileSync('public/favicon.svg', 'utf8').replace(
    '<svg ',
    '<svg x="8" y="16" width="48" height="32" ',
  );
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${size}" height="${size}" viewBox="0 0 64 64">
    <rect width="64" height="64" rx="10" fill="${paper}"/>${mark}</svg>`;
}

export const GET: APIRoute = async ({ props }) => {
  const svg = props.size ? icon(props.size) : preview(props.lang);
  const png = await sharp(Buffer.from(svg)).png().toBuffer();
  return new Response(new Uint8Array(png), { headers: { 'Content-Type': 'image/png' } });
};
