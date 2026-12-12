import { defineConfig } from 'astro/config';
import sitemap from '@astrojs/sitemap';
import tailwindcss from '@tailwindcss/vite';

import { privacyPaths } from './src/lib/i18n';

export default defineConfig({
  site: 'https://franciscoknebel.com',
  integrations: [
    sitemap({
      filter: (url) => !new URL(url).pathname.endsWith('/search/'),
      i18n: { defaultLocale: 'en', locales: { en: 'en', pt: 'pt' } },
      serialize(item) {
        if (Object.values(privacyPaths).includes(new URL(item.url).pathname)) {
          item.links = Object.entries(privacyPaths).map(([lang, path]) => ({
            lang,
            url: new URL(path, item.url).href,
          }));
        }
        return item;
      },
    }),
  ],
  vite: { plugins: [tailwindcss()] },
  i18n: {
    defaultLocale: 'en',
    locales: ['en', 'pt'],
    routing: { prefixDefaultLocale: false },
  },
});
