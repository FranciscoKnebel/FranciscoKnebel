import type { Lang } from '../types';

export const homePath = (lang: Lang) => (lang === 'pt' ? '/pt/' : '/');

export const privacyPaths = { en: '/privacy/', pt: '/pt/privacidade/' };

export function localePaths(pathname: string): Record<Lang, string> {
  const path = pathname.replace(/^\/pt(?=\/|$)/, '').replace(/\/?$/, '/');
  if (path === '/privacy/' || path === '/privacidade/') return privacyPaths;
  return { en: path, pt: '/pt' + path };
}
