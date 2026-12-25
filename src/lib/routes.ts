import type { Lang } from '../types';

export const locales: Record<Lang, string> = {
  en: 'en',
  pt: 'pt-BR',
};

export const ogLocales: Record<Lang, string> = {
  en: 'en_US',
  pt: 'pt_BR',
};

export const staticPages = ['home', 'projects', 'publications', 'cv', 'privacy', 'search'] as const;
export type StaticPageId = (typeof staticPages)[number];

export type ContentGroup =
  'home' | 'projects' | 'case_study' | 'publications' | 'cv' | 'privacy' | 'search' | 'error';

export interface RouteEntry {
  id: string;
  paths: Record<Lang, string>;
  contentGroup: ContentGroup;
  indexable: boolean;
}

export const routeTable: Record<StaticPageId, RouteEntry> = {
  home: {
    id: 'home',
    paths: { en: '/', pt: '/pt/' },
    contentGroup: 'home',
    indexable: true,
  },
  projects: {
    id: 'projects',
    paths: { en: '/projects/', pt: '/pt/projects/' },
    contentGroup: 'projects',
    indexable: true,
  },
  publications: {
    id: 'publications',
    paths: { en: '/publications/', pt: '/pt/publications/' },
    contentGroup: 'publications',
    indexable: true,
  },
  cv: {
    id: 'cv',
    paths: { en: '/cv/', pt: '/pt/cv/' },
    contentGroup: 'cv',
    indexable: true,
  },
  privacy: {
    id: 'privacy',
    paths: { en: '/privacy/', pt: '/pt/privacidade/' },
    contentGroup: 'privacy',
    indexable: true,
  },
  search: {
    id: 'search',
    paths: { en: '/search/', pt: '/pt/search/' },
    contentGroup: 'search',
    indexable: false,
  },
};

export const homePath = (lang: Lang) => routeTable.home.paths[lang];
export const privacyPaths = routeTable.privacy.paths;
export const pagePath = (page: StaticPageId, lang: Lang) => routeTable[page].paths[lang];
export const studyPath = (slug: string, lang: Lang) =>
  lang === 'pt' ? `/pt/projects/${slug}/` : `/projects/${slug}/`;

export function normalizePathname(pathname: string): string {
  const clean = pathname.split(/[?#]/)[0] || '/';
  return clean.endsWith('/') ? clean : `${clean}/`;
}

export function localePaths(pathname: string): Record<Lang, string> {
  const normalized = normalizePathname(pathname);
  for (const entry of Object.values(routeTable)) {
    if (entry.paths.en === normalized || entry.paths.pt === normalized) {
      return entry.paths;
    }
  }
  const base = normalized.replace(/^\/pt(?=\/|$)/, '') || '/';
  if (base === '/privacy/' || base === '/privacidade/') return privacyPaths;
  return { en: base, pt: '/pt' + base };
}

export function alternateLinks(
  pathname: string,
  site: URL,
): Array<{ hreflang: string; href: string }> {
  const paths = localePaths(pathname);
  return [
    { hreflang: locales.en, href: new URL(paths.en, site).href },
    { hreflang: locales.pt, href: new URL(paths.pt, site).href },
    { hreflang: 'x-default', href: new URL(paths.en, site).href },
  ];
}

export function contentGroupForPath(pathname: string): ContentGroup {
  if (pathname.startsWith('/404')) return 'error';
  const normalized = normalizePathname(pathname);
  for (const entry of Object.values(routeTable)) {
    if (entry.paths.en === normalized || entry.paths.pt === normalized) {
      return entry.contentGroup;
    }
  }
  const base = normalized.replace(/^\/pt(?=\/|$)/, '');
  if (/^\/projects\/[^/]+\/$/.test(base)) return 'case_study';
  return 'home';
}

export function ogCardPath(pathname: string, lang: Lang): string {
  const suffix = lang === 'pt' ? '.pt.png' : '.png';
  const normalized = normalizePathname(pathname);
  if (normalized === '/' || normalized === '/pt/') return `/og-image${suffix}`;
  const base = normalized.replace(/^\/pt(?=\/|$)/, '');
  if (base === '/projects/') return `/og/projects${suffix}`;
  if (base === '/publications/') return `/og/publications${suffix}`;
  if (base === '/cv/') return `/og/cv${suffix}`;
  if (base === '/privacy/' || base === '/privacidade/') return `/og/privacy${suffix}`;
  const studyMatch = base.match(/^\/projects\/([^/]+)\/$/);
  if (studyMatch) return `/og/projects-${studyMatch[1]}${suffix}`;
  return `/og-image${suffix}`;
}

export function indexableRoutes(studySlugs: string[]): RouteEntry[] {
  const base = staticPages.map((id) => routeTable[id]).filter((entry) => entry.indexable);
  const studyEntries: RouteEntry[] = [...studySlugs].sort().map((slug) => ({
    id: `study:${slug}`,
    paths: { en: studyPath(slug, 'en'), pt: studyPath(slug, 'pt') },
    contentGroup: 'case_study',
    indexable: true,
  }));
  return [...base, ...studyEntries];
}
