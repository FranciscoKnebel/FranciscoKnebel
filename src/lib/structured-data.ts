import type { Lang, Publication } from '../types';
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

export function publicationList(publications: Publication[], url: string) {
  return {
    '@context': 'https://schema.org',
    '@type': 'ItemList',
    url,
    numberOfItems: publications.length,
    itemListElement: publications.map((publication, index) => ({
      '@type': 'ListItem',
      position: index + 1,
      item: {
        '@type': publication.type.endsWith('Thesis') ? 'Thesis' : 'ScholarlyArticle',
        name: publication.title,
        url: publication.url,
        datePublished: String(publication.year),
        genre: publication.type,
        ...(publication.type === 'Preprint' ? { creativeWorkStatus: 'Preprint' } : {}),
        author: publication.authors.map((name) => ({ '@type': 'Person', name })),
      },
    })),
  };
}
