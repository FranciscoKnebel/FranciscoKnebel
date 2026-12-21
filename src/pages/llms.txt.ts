import type { APIRoute } from 'astro';
import social from '../data/social.json';
import ui from '../data/ui.json';
import { publications } from '../lib/publications';
import { pagePath, studyPath } from '../lib/routes';
import { studies } from '../lib/studies';

export const GET: APIRoute = async ({ site }) => {
  const origin = site!.origin;
  const enStudies = await studies('en');
  const ptStudies = await studies('pt');

  const lines = [
    '# Francisco Knebel',
    '',
    '> Software engineer (CIO and lead engineer at Dawntech Inc.) and M.Sc. Computer Science researcher (UFRGS) based in Porto Alegre, Brazil. Focus on distributed systems, digital twins, cloud/edge computing, and computer networks.',
    '',
    '## English (en)',
    '',
    `- [Home](${origin}${pagePath('home', 'en')}): ${ui.en.meta.description}`,
    `- [Case studies](${origin}${pagePath('projects', 'en')}): ${ui.en.projects.intro}`,
    ...enStudies.map(
      ({ slug, entry }) =>
        `  - [${entry.data.title}](${origin}${studyPath(slug, 'en')}): ${entry.data.summary}`,
    ),
    `- [Publications](${origin}${pagePath('publications', 'en')}): ${publications.length} academic works with filters and [BibTeX export](${origin}/publications.bib).`,
    `- [Curriculum vitae](${origin}${pagePath('cv', 'en')}): Printable HTML resume and [PDF download](${origin}/cv/francisco-knebel-en.pdf).`,
    `- [Privacy and analytics](${origin}${pagePath('privacy', 'en')}): Opt-in analytics policy and browser preferences.`,
    '',
    '## Português (pt-BR)',
    '',
    `- [Página inicial](${origin}${pagePath('home', 'pt')}): ${ui.pt.meta.description}`,
    `- [Estudos de caso](${origin}${pagePath('projects', 'pt')}): ${ui.pt.projects.intro}`,
    ...ptStudies.map(
      ({ slug, entry }) =>
        `  - [${entry.data.title}](${origin}${studyPath(slug, 'pt')}): ${entry.data.summary}`,
    ),
    `- [Publicações](${origin}${pagePath('publications', 'pt')}): ${publications.length} trabalhos acadêmicos com filtros e [exportação BibTeX](${origin}/publications.bib).`,
    `- [Currículo](${origin}${pagePath('cv', 'pt')}): Currículo imprimível e [download em PDF](${origin}/cv/francisco-knebel-pt.pdf).`,
    `- [Privacidade e Analytics](${origin}${pagePath('privacy', 'pt')}): Política de consentimento prévio e preferências do navegador.`,
    '',
    '## Contact and profiles',
    '',
    '- Email: contato@franciscoknebel.com',
    `- Consulting and software services: ${social.business.href}`,
    `- GitHub: ${social.github.href}`,
    `- LinkedIn: ${social.linkedin.href}`,
    `- Google Scholar: ${social.scholar.href}`,
    `- ResearchGate: ${social.researchGate.href}`,
    `- Lattes: ${social.lattes.href}`,
    `- ORCID: ${social.orcid.href}`,
    '',
  ];

  return new Response(lines.join('\n'), {
    headers: { 'Content-Type': 'text/plain; charset=utf-8' },
  });
};
