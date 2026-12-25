import type { Publication } from '../types';
import raw from '../data/publications.json' with { type: 'json' };
import metadata from '../data/publications-meta.json' with { type: 'json' };

const overrides: Record<string, Partial<Publication>> = metadata;
const titleKey = (value: string) =>
  value.normalize('NFC').trim().toLowerCase().replace(/\s+/g, ' ');
export const publications: Publication[] = raw
  .map((p) => ({ ...p, ...overrides[titleKey(p.title)] }))
  .sort((a, b) => b.year - a.year || a.title.localeCompare(b.title, 'en'));

export const theses = ['M.Sc. Thesis', 'B.Sc. Thesis'].map((type) =>
  publications.find((pub) => pub.type === type),
);

export const featured = [...publications]
  .sort((a, b) => (b.citations ?? 0) - (a.citations ?? 0))
  .slice(0, 3);
// Legacy syncs omitted the UTC suffix. Parse them the same way on Pages and locally.
const dates = raw.map(({ last_sync }) =>
  Date.parse(/(?:Z|[+-]\d{2}:?\d{2})$/i.test(last_sync) ? last_sync : last_sync + 'Z'),
);
export const lastSync =
  dates.length && dates.every(Number.isFinite) ? new Date(Math.min(...dates)) : null;

const slugify = (value: string) =>
  value
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '');

function lastName(author: string): string {
  if (author.includes(',')) return slugify(author.split(',')[0]) || 'anon';
  const parts = author.trim().split(/\s+/);
  return slugify(parts[parts.length - 1] ?? 'anon');
}

function titleWord(title: string): string {
  const cleaned = title
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase();
  const word = cleaned
    .replace(/[^a-z0-9\s]/g, '')
    .split(/\s+/)
    .filter((word) => word && !['a', 'an', 'the'].includes(word))[0];
  return slugify(word ?? 'work');
}

function bibType(type: string): string {
  switch (type) {
    case 'Journal Article':
      return 'article';
    case 'Conference':
      return 'inproceedings';
    case 'M.Sc. Thesis':
      return 'mastersthesis';
    default:
      return 'misc';
  }
}

function escapeBibTex(value: string): string {
  const replacements: Record<string, string> = {
    '\\': '\\textbackslash{}',
    '{': '\\{',
    '}': '\\}',
    '%': '\\%',
    '&': '\\&',
    '#': '\\#',
    _: '\\_',
    $: '\\$',
    '~': '\\textasciitilde{}',
    '^': '\\textasciicircum{}',
  };
  return value.replace(/[\\{}%&#_$~^]/g, (character) => replacements[character]);
}

function suffix(index: number): string {
  let result = '';
  while (index > 0) {
    index -= 1;
    result = String.fromCharCode(97 + (index % 26)) + result;
    index = Math.floor(index / 26);
  }
  return result;
}

interface BibEntry {
  key: string;
  entry: string;
}

export function buildBibliography(publications: Publication[]): BibEntry[] {
  const used = new Set<string>();

  return publications.map((publication) => {
    const base = `${lastName(publication.authors[0] ?? 'anon')}${publication.year}${titleWord(publication.title)}`;
    let index = 0;
    while (used.has(`${base}${suffix(index)}`)) index += 1;
    const key = `${base}${suffix(index)}`;
    used.add(key);

    const type = bibType(publication.type);
    const fields = [
      `  author = {${publication.authors.map(escapeBibTex).join(' and ')}}`,
      `  title = {${escapeBibTex(publication.title)}}`,
    ];

    if (type === 'article') {
      fields.push(`  journal = {${escapeBibTex(publication.venue)}}`);
    } else if (type === 'inproceedings') {
      fields.push(`  booktitle = {${escapeBibTex(publication.venue)}}`);
    } else if (publication.type === 'M.Sc. Thesis' || publication.type === 'B.Sc. Thesis') {
      fields.push(
        `  school = {Universidade Federal do Rio Grande do Sul (UFRGS)}`,
        `  type = {${escapeBibTex(publication.type)}}`,
      );
    }

    if (publication.type === 'Preprint') {
      fields.push(`  howpublished = {${escapeBibTex(publication.venue)}}`);
    }

    fields.push(`  year = {${publication.year}}`);
    // BibLaTeX reads URI fields verbatim. Only encode characters that could break the field.
    if (publication.url) {
      const uri = publication.url.replace(/[{}\\\s]/g, encodeURIComponent);
      fields.push(`  url = {${uri}}`);
    }

    return { key, entry: `@${type}{${key},\n${fields.join(',\n')}\n}` };
  });
}

export const bibliography = buildBibliography(publications);
