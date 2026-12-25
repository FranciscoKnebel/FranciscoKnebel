import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { openSync } from 'fontkit';
import sharp from 'sharp';
import twins from '../assets/twins.svg?raw';
import ui from '../data/ui.json';
import type { Lang } from '../types';

const paper = '#f8f8f5';
const ink = '#191917';
const muted = '#5d5e59';
const accent = '#fa4616';

const require = createRequire(import.meta.url);
const fontCache = new Map<400 | 600, ReturnType<typeof openSync>>();

function getFont(weight: 400 | 600) {
  let font = fontCache.get(weight);
  if (!font) {
    const file = '@fontsource/geist/files/geist-latin-' + weight + '-normal.woff';
    font = openSync(require.resolve(file));
    fontCache.set(weight, font);
  }
  if (!('layout' in font)) throw new Error('Expected a single Geist font');
  return font;
}

function measure(value: string, size: number, weight: 400 | 600): number {
  const font = getFont(weight);
  const { advanceWidth } = font.layout(value);
  return (advanceWidth / font.unitsPerEm) * size;
}

function wrapLines(
  value: string,
  maxWidth: number,
  size: number,
  weight: 400 | 600,
  maxLines = 3,
): string[] {
  const words = value.trim().split(/\s+/).filter(Boolean);
  const lines: string[] = [];
  let current = '';
  for (const word of words) {
    const candidate = current ? `${current} ${word}` : word;
    if (!current || measure(candidate, size, weight) <= maxWidth) {
      current = candidate;
    } else {
      lines.push(current);
      current = word;
      if (lines.length === maxLines - 1) break;
    }
  }
  if (current) lines.push(current);
  const consumed = lines.join(' ').split(/\s+/).length;
  if (consumed < words.length && lines.length > 0) {
    const rest = words.slice(consumed).join(' ');
    const last = `${lines[lines.length - 1]} ${rest}`;
    lines[lines.length - 1] = last;
  }
  return lines;
}

// Outlines use the same local typeface on developer machines and CI runners.
function renderLine(
  value: string,
  x: number,
  y: number,
  size: number,
  weight: 400 | 600,
  maxWidth = 540,
  fill = ink,
) {
  const font = getFont(weight);
  const { glyphs, positions, advanceWidth } = font.layout(value);
  const scale = Math.min(size / font.unitsPerEm, maxWidth / Math.max(advanceWidth, 1));
  let cursor = 0;
  const paths = glyphs.map((glyph, index) => {
    const pos = positions[index];
    const left = cursor + pos.xOffset;
    cursor += pos.xAdvance;
    return `<path transform="translate(${left} ${pos.yOffset})" d="${glyph.path.toSVG()}"/>`;
  });
  return `<g fill="${fill}" transform="translate(${x} ${y}) scale(${scale} ${-scale})">${paths.join('')}</g>`;
}

function butterflyGraphic(x = 633, y = 95, width = 535, height = 445) {
  return twins
    .replace('<svg ', `<svg x="${x}" y="${y}" width="${width}" height="${height}" `)
    .replaceAll('currentColor', ink)
    .replaceAll('var(--accent)', accent)
    .replaceAll('var(--paper)', paper);
}

export function homeCardSvg(lang: Lang): string {
  return `<svg xmlns="http://www.w3.org/2000/svg" width="1200" height="630" fill="${ink}">
    <rect width="1200" height="630" fill="${paper}"/>
    <circle cx="86" cy="142" r="8" fill="${accent}"/>
    ${renderLine(ui[lang].hero.role, 107, 150, 27, 400, 520, ink)}
    ${renderLine('Francisco', 70, 287, 114, 600, 540, ink)}
    ${renderLine('Knebel', 70, 401, 114, 600, 540, ink)}
    ${renderLine('franciscoknebel.com', 78, 510, 27, 400, 520, muted)}
    ${butterflyGraphic()}
  </svg>`;
}

export function pageCardSvg(options: { eyebrow: string; title: string; footer: string }): string {
  const twoLines = wrapLines(options.title, 540, 64, 600, 2);
  const useThree = twoLines.length > 2 || measure(twoLines.at(-1) ?? '', 64, 600) > 540;
  const titleSize = useThree ? 52 : 64;
  const lines = useThree ? wrapLines(options.title, 540, titleSize, 600, 3) : twoLines;
  const lineStep = useThree ? 64 : 76;
  const startY = lines.length === 1 ? 315 : lines.length === 2 ? 275 : 245;
  const titleSvg = lines
    .map((text, idx) => renderLine(text, 74, startY + idx * lineStep, titleSize, 600, 550, ink))
    .join('\n');

  return `<svg xmlns="http://www.w3.org/2000/svg" width="1200" height="630" fill="${ink}">
    <rect width="1200" height="630" fill="${paper}"/>
    <circle cx="86" cy="132" r="8" fill="${accent}"/>
    ${renderLine(options.eyebrow, 107, 140, 25, 400, 520, muted)}
    ${titleSvg}
    ${renderLine(options.footer, 74, 520, 25, 400, 540, muted)}
    ${butterflyGraphic(670, 115, 480, 400)}
  </svg>`;
}

export function iconSvg(size: number): string {
  const mark = readFileSync('public/favicon.svg', 'utf8').replace(
    '<svg ',
    '<svg x="8" y="16" width="48" height="32" ',
  );
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${size}" height="${size}" viewBox="0 0 64 64">
    <rect width="64" height="64" rx="10" fill="${paper}"/>${mark}</svg>`;
}

export async function renderPng(svg: string): Promise<Buffer> {
  return sharp(Buffer.from(svg)).png().toBuffer();
}

export async function renderFaviconIco(): Promise<Buffer> {
  const png = await renderPng(iconSvg(32));
  const header = Buffer.alloc(6);
  header.writeUInt16LE(0, 0); // reserved
  header.writeUInt16LE(1, 2); // ICO type
  header.writeUInt16LE(1, 4); // 1 image

  const entry = Buffer.alloc(16);
  entry.writeUInt8(32, 0); // width
  entry.writeUInt8(32, 1); // height
  entry.writeUInt8(0, 2); // color palette
  entry.writeUInt8(0, 3); // reserved
  entry.writeUInt16LE(1, 4); // color planes
  entry.writeUInt16LE(32, 6); // bits per pixel
  entry.writeUInt32LE(png.length, 8); // image size
  entry.writeUInt32LE(header.length + entry.length, 12); // image offset

  return Buffer.concat([header, entry, png]);
}
