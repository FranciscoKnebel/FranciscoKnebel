import type { APIRoute } from 'astro';
import ui from '../../data/ui.json';
import { pageCardSvg, renderPng } from '../../lib/og';
import { studies } from '../../lib/studies';
import type { Lang } from '../../types';

interface CardProps {
  eyebrow: string;
  title: string;
  footer: string;
}

export async function getStaticPaths() {
  const paths: Array<{ params: { card: string }; props: CardProps }> = [];

  for (const lang of ['en', 'pt'] as const satisfies readonly Lang[]) {
    const suffix = lang === 'pt' ? '.pt' : '';
    const brand = 'Francisco Knebel';
    const host = lang === 'pt' ? 'franciscoknebel.com/pt/' : 'franciscoknebel.com/';

    paths.push(
      {
        params: { card: `projects${suffix}` },
        props: {
          eyebrow: `${brand} · ${ui[lang].sections.projects}`,
          title: ui[lang].projects.studies,
          footer: `${host}projects/`,
        },
      },
      {
        params: { card: `publications${suffix}` },
        props: {
          eyebrow: `${brand} · ${ui[lang].sections.research}`,
          title: ui[lang].research.publications,
          footer: `${host}publications/`,
        },
      },
      {
        params: { card: `cv${suffix}` },
        props: {
          eyebrow: `${brand} · ${ui[lang].hero.role}`,
          title: ui[lang].cv.title,
          footer: `${host}cv/`,
        },
      },
      {
        params: { card: `privacy${suffix}` },
        props: {
          eyebrow: `${brand} · ${lang === 'pt' ? 'Privacidade e Analytics' : 'Privacy and analytics'}`,
          title: lang === 'pt' ? 'Privacidade' : 'Privacy',
          footer:
            lang === 'pt' ? 'franciscoknebel.com/pt/privacidade/' : 'franciscoknebel.com/privacy/',
        },
      },
    );

    for (const { slug, entry } of await studies(lang)) {
      paths.push({
        params: { card: `projects-${slug}${suffix}` },
        props: {
          eyebrow: `${brand} · ${ui[lang].projects.studies}`,
          title: entry.data.title,
          footer: `${host}projects/${slug}/`,
        },
      });
    }
  }

  return paths;
}

export const GET: APIRoute = async ({ props }) => {
  const png = await renderPng(pageCardSvg(props as CardProps));
  return new Response(new Uint8Array(png), {
    headers: { 'Content-Type': 'image/png' },
  });
};
