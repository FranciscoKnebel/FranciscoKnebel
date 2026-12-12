import type { Lang } from '../types';
import ui from '../data/ui.json' with { type: 'json' };
import social from '../data/social.json' with { type: 'json' };

export function person(site: URL, lang: Lang) {
  return {
    '@context': 'https://schema.org',
    '@type': 'Person',
    '@id': new URL('/#person', site).href,
    name: 'Francisco Knebel',
    url: site.href,
    description: ui[lang].meta.description,
    alumniOf: {
      '@type': 'CollegeOrUniversity',
      name: 'Universidade Federal do Rio Grande do Sul',
      url: 'https://ufrgs.br',
    },
    sameAs: Object.values(social).map((link) => link.href),
  };
}

// JSON-LD is embedded directly in HTML. Keep markup in data from ending the script.
export const jsonLd = (value: unknown) => JSON.stringify(value).replace(/</g, '\\u003c');
