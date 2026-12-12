import { getCollection } from 'astro:content';
import projects from '../data/projects.json';
import type { Lang, Project } from '../types';

const featured: Project[] = projects;

export async function studies(lang: Lang) {
  const entries = await getCollection('studies');
  const ids = new Set(entries.map((entry) => entry.id));
  for (const project of featured) {
    if (!ids.has(lang + '/' + project.slug)) throw new Error('Missing study for ' + project.slug);
  }
  return entries
    .filter((entry) => entry.id.startsWith(lang + '/'))
    .map((entry) => {
      const slug = entry.id.slice(lang.length + 1);
      const other = (lang === 'pt' ? 'en/' : 'pt/') + slug;
      if (!ids.has(other)) throw new Error('Missing translation for ' + entry.id);
      const project = featured.find((item) => item.slug === slug);
      return { slug, entry, project };
    })
    .sort((a, b) => a.entry.data.title.localeCompare(b.entry.data.title, lang));
}

export async function studyPaths(lang: Lang) {
  return (await studies(lang)).map(({ slug, entry, project }) => ({
    params: { slug },
    props: { entry, project },
  }));
}
