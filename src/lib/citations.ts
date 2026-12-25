import type { Publication } from '../types';
import { copyToClipboard } from './clipboard';

const PARTICLES = new Set(['da', 'das', 'de', 'do', 'dos', 'e']);

function formatIeeeAuthor(name: string): string {
  const trimmed = name.trim();
  if (trimmed.includes(',')) {
    const [last, rest] = trimmed.split(',').map((part) => part.trim());
    const initials = rest
      .split(/\s+/)
      .filter(Boolean)
      .map((part) =>
        PARTICLES.has(part.toLowerCase()) ? part.toLowerCase() : `${part[0].toUpperCase()}.`,
      )
      .join(' ');
    return initials ? `${initials} ${last}` : last;
  }
  const parts = trimmed.split(/\s+/).filter(Boolean);
  if (parts.length <= 1) return trimmed;
  const last = parts[parts.length - 1];
  const given = parts
    .slice(0, -1)
    .map((part) =>
      PARTICLES.has(part.toLowerCase()) ? part.toLowerCase() : `${part[0].toUpperCase()}.`,
    )
    .join(' ');
  return `${given} ${last}`;
}

function formatAbntAuthor(name: string): string {
  const trimmed = name.trim();
  if (trimmed.includes(',')) {
    const [last, rest] = trimmed.split(',').map((part) => part.trim());
    return `${last.toUpperCase()}, ${rest}`;
  }
  const parts = trimmed.split(/\s+/).filter(Boolean);
  if (parts.length <= 1) return trimmed.toUpperCase();
  const last = parts[parts.length - 1].toUpperCase();
  const given = parts.slice(0, -1).join(' ');
  return `${last}, ${given}`;
}

export function formatIeee(pub: Publication): string {
  const authors = pub.authors.map(formatIeeeAuthor);
  const authorStr =
    authors.length > 2
      ? `${authors.slice(0, -1).join(', ')}, and ${authors[authors.length - 1]}`
      : authors.length === 2
        ? `${authors[0]} and ${authors[1]}`
        : (authors[0] ?? '');
  const parts = [`${authorStr}, "${pub.title},"`];
  if (pub.type === 'M.Sc. Thesis' || pub.type === 'B.Sc. Thesis') {
    parts.push(`${pub.type}, Universidade Federal do Rio Grande do Sul (UFRGS), ${pub.year}.`);
  } else if (pub.type === 'Conference') {
    parts.push(`in ${pub.venue}, ${pub.year}.`);
  } else {
    parts.push(`${pub.venue}, ${pub.year}.`);
  }
  if (pub.url) parts.push(`Available: ${pub.url}`);
  return parts.join(' ');
}

export function formatAbnt(pub: Publication): string {
  const authors = pub.authors.map(formatAbntAuthor).join('; ');
  const venuePart =
    pub.type === 'M.Sc. Thesis'
      ? `Dissertação (Mestrado em Ciência da Computação) - Universidade Federal do Rio Grande do Sul (UFRGS), ${pub.year}.`
      : pub.type === 'B.Sc. Thesis'
        ? `Trabalho de Conclusão de Curso (Engenharia da Computação) - Universidade Federal do Rio Grande do Sul (UFRGS), ${pub.year}.`
        : `${pub.venue}, ${pub.year}.`;
  const parts = [`${authors}. ${pub.title}. ${venuePart}`];
  if (pub.url) parts.push(`Disponível em: ${pub.url}.`);
  return parts.join(' ');
}

export function initCitationTools() {
  const panels = document.querySelectorAll<HTMLElement>('[data-citation-panel]');
  for (const panel of panels) {
    if (panel.dataset.ready === 'true') continue;
    panel.dataset.ready = 'true';

    const toolbar = panel.querySelector<HTMLElement>('[data-citation-toolbar]');
    const pre = panel.querySelector<HTMLElement>('pre');
    const copyBtn = panel.querySelector<HTMLButtonElement>('[data-citation-copy]');
    const status = panel.querySelector<HTMLElement>('[role="status"]');
    if (!toolbar || !pre || !copyBtn || !status) continue;

    const formats: Record<string, string> = {
      bibtex: panel.dataset.bibtex ?? pre.textContent ?? '',
      ieee: panel.dataset.ieee ?? '',
      abnt: panel.dataset.abnt ?? '',
    };

    const formatButtons = Array.from(
      toolbar.querySelectorAll<HTMLButtonElement>('button[data-format]'),
    );
    let currentFormat = 'bibtex';

    for (const button of formatButtons) {
      button.addEventListener('click', () => {
        const next = button.dataset.format ?? 'bibtex';
        if (!formats[next]) return;
        currentFormat = next;
        pre.textContent = formats[next];
        status.textContent = '';
        for (const item of formatButtons) {
          item.setAttribute('aria-pressed', String(item === button));
        }
      });
    }

    copyBtn.addEventListener('click', async () => {
      status.textContent = '';
      const text = pre.textContent ?? '';
      const copied = await copyToClipboard(text, pre);
      if (copied) {
        status.textContent = copyBtn.dataset.success ?? '';
        document.dispatchEvent(
          new CustomEvent('site:citation-copy', { detail: { format: currentFormat } }),
        );
      } else {
        status.textContent = copyBtn.dataset.manual ?? '';
      }
    });

    toolbar.hidden = false;
  }
}
