import type { Lang } from '../types';
import type { StaticPageId } from './routes';

export type CampaignPage = Exclude<StaticPageId, 'search'>;

export const sources = [
  'linkedin',
  'github',
  'scholar',
  'orcid',
  'lattes',
  'researchgate',
  'knebel',
  'newsletter',
  'email',
  'partners',
  'print',
] as const;

export const media = ['social', 'profile', 'referral', 'email', 'qr', 'organic'] as const;

export const campaigns: Record<CampaignPage, Record<Lang, string>> = {
  home: { en: 'portfolio', pt: 'portfolio' },
  projects: { en: 'case_studies', pt: 'case_studies' },
  publications: { en: 'publications', pt: 'publications' },
  cv: { en: 'cv', pt: 'cv' },
  privacy: { en: 'privacy', pt: 'privacy' },
};

export const campaignPages = Object.keys(campaigns) as CampaignPage[];

const allowedSources: readonly string[] = sources;
const allowedMedia: readonly string[] = media;
const allowedCampaigns: readonly string[] = Object.values(campaigns).flatMap((pair) =>
  Object.values(pair),
);

export function campaignFields(params: URLSearchParams): Record<string, string> {
  const fields: Record<string, string> = {};
  const source = params.get('utm_source')?.trim().toLowerCase();
  const medium = params.get('utm_medium')?.trim().toLowerCase();
  const name = params.get('utm_campaign')?.trim().toLowerCase();

  if (source && allowedSources.includes(source)) fields.campaign_source = source;
  if (medium && allowedMedia.includes(medium)) fields.campaign_medium = medium;
  if (name && allowedCampaigns.includes(name)) fields.campaign_name = name;
  return fields;
}

export function buildCampaignUrl(
  site: string | URL,
  lang: string,
  page: string,
  source: string,
  medium: string,
  resolvePath: (targetPage: CampaignPage, targetLang: Lang) => string,
): string | null {
  if (lang !== 'en' && lang !== 'pt') return null;
  if (!campaignPages.includes(page as CampaignPage)) return null;
  if (!allowedSources.includes(source) || !allowedMedia.includes(medium)) return null;

  const targetPage = page as CampaignPage;
  const url = new URL(resolvePath(targetPage, lang), site);
  url.searchParams.set('utm_source', source);
  url.searchParams.set('utm_medium', medium);
  url.searchParams.set('utm_campaign', campaigns[targetPage][lang]);
  return url.href;
}
