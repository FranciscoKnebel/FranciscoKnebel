import type { Lang } from '../types';
import ui from '../data/ui.json';
import experiences from '../data/experiences.json';
import projects from '../data/projects.json';
import { publications, theses } from './publications';
import { homePath } from './i18n';

interface Entry {
  title: string;
  detail: string;
  date?: string;
  href?: string;
}
interface Section {
  heading: string;
  entries: Entry[];
}

export function cvData(lang: Lang, site: URL) {
  const t = ui[lang];
  const home = new URL(homePath(lang), site);
  const pages: Section[][] = [
    [
      {
        heading: t.sections.experience,
        entries: experiences.map((job) => ({
          title: job.role[lang] + ' · ' + job.company,
          date: job.period[lang],
          href: job.companyUrl,
          detail: job.summary[lang],
        })),
      },
      {
        heading: t.cv.education,
        entries: t.research.degrees.map((degree, i) => ({
          title: degree + ' · UFRGS',
          date: theses[i]?.year.toString(),
          href: theses[i]?.url,
          detail: theses[i]?.title ?? '',
        })),
      },
    ],
    [
      {
        heading: t.projects.title,
        entries: projects.map((project) => ({
          title: project.name[lang],
          href: new URL('projects/' + project.slug + '/', home).href,
          detail: project.description[lang],
        })),
      },
      {
        heading: t.cv.papers,
        entries: publications
          .filter((paper) => !paper.type.endsWith('Thesis'))
          .slice(0, 4)
          .map((paper) => ({
            title: paper.title,
            date: String(paper.year),
            detail: paper.venue + (paper.type === 'Preprint' ? ' · Preprint' : ''),
            href: paper.url,
          })),
      },
    ],
  ];
  return {
    lang,
    name: 'Francisco Paiva Knebel',
    email: 'contato@franciscoknebel.com',
    role: t.hero.role,
    location: t.footer.location,
    label: t.cv.title,
    home,
    catalog: new URL('publications/', home),
    pdf: '/cv/francisco-knebel-' + lang + '.pdf',
    pages,
  };
}
