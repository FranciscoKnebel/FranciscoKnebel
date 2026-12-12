export type Lang = 'en' | 'pt';

export interface Project {
  slug: string;
  name: Record<Lang, string>;
  description: Record<Lang, string>;
  tags: string[];
  href: string;
  repo?: string;
}

export interface Publication {
  title: string;
  type: string;
  venue: string;
  year: number;
  authors: string[];
  url?: string;
  citations?: number;
  venueUrl?: string;
  advisor?: string;
  advisorUrl?: string;
}
