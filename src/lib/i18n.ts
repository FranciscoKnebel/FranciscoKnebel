import type { Lang } from '../types';

export const homePath = (lang: Lang) => (lang === 'pt' ? '/pt/' : '/');

export function localePaths(pathname: string): Record<Lang, string> {
  const path = pathname.replace(/^\/pt(?=\/|$)/, '').replace(/\/?$/, '/');
  return { en: path, pt: '/pt' + path };
}
