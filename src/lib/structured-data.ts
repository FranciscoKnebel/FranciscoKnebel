import type { Lang, Project, Publication } from '../types';
import interests from '../data/interests.json' with { type: 'json' };
import social from '../data/social.json' with { type: 'json' };
import ui from '../data/ui.json' with { type: 'json' };
import { homePath, locales, pagePath } from './routes';

export interface BreadcrumbItem {
  name: string;
  url: string;
}

const websiteId = (site: URL) => new URL('/#website', site).href;
const personId = (site: URL) => new URL('/#person', site).href;

export function websiteNode(site: URL) {
  return {
    '@type': 'WebSite',
    '@id': websiteId(site),
    name: 'Francisco Knebel',
    url: site.href,
    inLanguage: [locales.en, locales.pt],
    author: { '@id': personId(site) },
    publisher: { '@id': personId(site) },
  };
}

export function personNode(site: URL, lang: Lang) {
  return {
    '@type': 'Person',
    '@id': personId(site),
    name: 'Francisco Knebel',
    alternateName: 'Francisco Paiva Knebel',
    url: site.href,
    image: new URL('/icon-512.png', site).href,
    jobTitle: ui[lang].hero.role,
    description: ui[lang].meta.description,
    email: 'mailto:contato@franciscoknebel.com',
    worksFor: {
      '@type': 'Organization',
      name: 'Dawntech Inc.',
      url: 'https://dawntech.dev',
    },
    alumniOf: {
      '@type': 'CollegeOrUniversity',
      name: 'Universidade Federal do Rio Grande do Sul',
      url: 'https://ufrgs.br',
    },
    knowsAbout: interests.map((item) => item[lang]),
    sameAs: Object.values(social).map((link) => link.href),
    contactPoint: {
      '@type': 'ContactPoint',
      contactType: 'inquiries',
      email: 'contato@franciscoknebel.com',
      availableLanguage: ['English', 'Portuguese'],
    },
  };
}

export function breadcrumbNode(url: string, items: BreadcrumbItem[]) {
  return {
    '@type': 'BreadcrumbList',
    '@id': `${url}#breadcrumb`,
    itemListElement: items.map((item, index) => ({
      '@type': 'ListItem',
      position: index + 1,
      name: item.name,
      item: item.url,
    })),
  };
}

export function homeGraph(site: URL, lang: Lang) {
  const url = new URL(homePath(lang), site).href;
  return {
    '@context': 'https://schema.org',
    '@graph': [
      websiteNode(site),
      personNode(site, lang),
      {
        '@type': 'ProfilePage',
        '@id': `${url}#webpage`,
        url,
        name: `${ui[lang].meta.title} | ${ui[lang].hero.role}`,
        description: ui[lang].meta.description,
        inLanguage: locales[lang],
        isPartOf: { '@id': websiteId(site) },
        about: { '@id': personId(site) },
        mainEntity: { '@id': personId(site) },
      },
    ],
  };
}

export function studiesCollectionGraph(
  site: URL,
  lang: Lang,
  entries: Array<{ slug: string; title: string; summary: string }>,
) {
  const homeUrl = new URL(homePath(lang), site).href;
  const url = new URL(pagePath('projects', lang), site).href;
  const homeLabel = lang === 'pt' ? 'Página inicial' : 'Home';
  const title = ui[lang].projects.studies;

  return {
    '@context': 'https://schema.org',
    '@graph': [
      websiteNode(site),
      personNode(site, lang),
      breadcrumbNode(url, [
        { name: homeLabel, url: homeUrl },
        { name: title, url },
      ]),
      {
        '@type': 'CollectionPage',
        '@id': `${url}#webpage`,
        url,
        name: title,
        description: ui[lang].projects.intro,
        inLanguage: locales[lang],
        isPartOf: { '@id': websiteId(site) },
        breadcrumb: { '@id': `${url}#breadcrumb` },
        mainEntity: {
          '@type': 'ItemList',
          '@id': `${url}#list`,
          numberOfItems: entries.length,
          itemListElement: entries.map((entry, index) => ({
            '@type': 'ListItem',
            position: index + 1,
            name: entry.title,
            url: new URL(`${homePath(lang)}projects/${entry.slug}/`, site).href,
          })),
        },
      },
    ],
  };
}

export function studyGraph(
  site: URL,
  lang: Lang,
  options: { title: string; summary: string; url: string; project?: Project },
) {
  const { title, summary, url, project } = options;
  const homeUrl = new URL(homePath(lang), site).href;
  const indexUrl = new URL(pagePath('projects', lang), site).href;
  const homeLabel = lang === 'pt' ? 'Página inicial' : 'Home';
  const repository =
    project?.repo ?? (project?.href.startsWith('https://github.com/') ? project.href : undefined);

  return {
    '@context': 'https://schema.org',
    '@graph': [
      websiteNode(site),
      personNode(site, lang),
      breadcrumbNode(url, [
        { name: homeLabel, url: homeUrl },
        { name: ui[lang].projects.studies, url: indexUrl },
        { name: title, url },
      ]),
      {
        '@type': 'WebPage',
        '@id': `${url}#webpage`,
        url,
        name: title,
        description: summary,
        inLanguage: locales[lang],
        isPartOf: { '@id': websiteId(site) },
        breadcrumb: { '@id': `${url}#breadcrumb` },
        mainEntity: { '@id': `${url}#work` },
      },
      {
        '@type': repository ? 'SoftwareSourceCode' : 'CreativeWork',
        '@id': `${url}#work`,
        name: project?.name[lang] ?? title,
        headline: title,
        description: summary,
        url,
        inLanguage: locales[lang],
        isPartOf: { '@id': websiteId(site) },
        keywords: project?.tags.join(', '),
        author: { '@id': personId(site) },
        ...(repository ? { codeRepository: repository } : {}),
      },
    ],
  };
}

export function publicationList(publications: Publication[], url: string) {
  return {
    '@type': 'ItemList',
    '@id': `${url}#list`,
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

export function publicationsGraph(site: URL, lang: Lang, publications: Publication[], url: string) {
  const homeUrl = new URL(homePath(lang), site).href;
  const homeLabel = lang === 'pt' ? 'Página inicial' : 'Home';
  const title = ui[lang].research.publications;

  return {
    '@context': 'https://schema.org',
    '@graph': [
      websiteNode(site),
      personNode(site, lang),
      breadcrumbNode(url, [
        { name: homeLabel, url: homeUrl },
        { name: title, url },
      ]),
      {
        '@type': 'CollectionPage',
        '@id': `${url}#webpage`,
        url,
        name: title,
        description: ui[lang].publicationsPage.description,
        inLanguage: locales[lang],
        isPartOf: { '@id': websiteId(site) },
        breadcrumb: { '@id': `${url}#breadcrumb` },
        mainEntity: { '@id': `${url}#list` },
      },
      publicationList(publications, url),
    ],
  };
}

export function cvGraph(site: URL, lang: Lang, url: string) {
  const homeUrl = new URL(homePath(lang), site).href;
  const homeLabel = lang === 'pt' ? 'Página inicial' : 'Home';
  const title = ui[lang].cv.title;

  return {
    '@context': 'https://schema.org',
    '@graph': [
      websiteNode(site),
      personNode(site, lang),
      breadcrumbNode(url, [
        { name: homeLabel, url: homeUrl },
        { name: title, url },
      ]),
      {
        '@type': 'ProfilePage',
        '@id': `${url}#webpage`,
        url,
        name: title,
        description: ui[lang].meta.description,
        inLanguage: locales[lang],
        isPartOf: { '@id': websiteId(site) },
        breadcrumb: { '@id': `${url}#breadcrumb` },
        mainEntity: { '@id': personId(site) },
      },
    ],
  };
}

export function privacyGraph(
  site: URL,
  lang: Lang,
  url: string,
  title: string,
  description: string,
) {
  const homeUrl = new URL(homePath(lang), site).href;
  const homeLabel = lang === 'pt' ? 'Página inicial' : 'Home';

  return {
    '@context': 'https://schema.org',
    '@graph': [
      websiteNode(site),
      personNode(site, lang),
      breadcrumbNode(url, [
        { name: homeLabel, url: homeUrl },
        { name: title, url },
      ]),
      {
        '@type': 'WebPage',
        '@id': `${url}#webpage`,
        url,
        name: title,
        description,
        inLanguage: locales[lang],
        isPartOf: { '@id': websiteId(site) },
        breadcrumb: { '@id': `${url}#breadcrumb` },
      },
    ],
  };
}

// JSON-LD is embedded directly in HTML. Keep markup in data from ending the script.
export const jsonLd = (value: unknown) => JSON.stringify(value).replace(/</g, '\\u003c');
