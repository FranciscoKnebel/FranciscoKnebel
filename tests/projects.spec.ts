import { expect, test } from '@playwright/test';
import projects from '../src/data/projects.json' with { type: 'json' };

for (const lang of ['en', 'pt'] as const) {
  const root = lang === 'en' ? '/' : '/pt/';
  const other = lang === 'en' ? 'pt' : 'en';
  const index = root + 'projects/';
  test(`project rows keep their original destinations alongside the ${lang} studies`, async ({
    page,
  }) => {
    await page.setViewportSize({ width: 320, height: 760 });
    await page.goto(root + '#projects');
    const rows = page.locator('#projects article');
    await expect(rows).toHaveCount(projects.length);
    for (const [i, project] of projects.entries()) {
      const row = rows.nth(i);
      await expect(row.locator('h3 a')).toHaveAttribute('href', project.href);
      const study = row.locator('a.internal');
      await expect(study).toHaveAttribute('href', index + project.slug + '/');
      await expect(study).toHaveAccessibleName(new RegExp(project.name[lang]));
      expect((await study.boundingBox())?.height).toBeGreaterThanOrEqual(44);
      await study.click({ trial: true });
      if (project.repo) {
        const code = row.locator(`a[href="${project.repo}"]`);
        await code.click({ trial: true });
      }
    }
    await rows.last().locator('a.internal').click();
    await expect(page).toHaveURL(index + projects.at(-1)!.slug + '/');
    await page.locator('main .back').click();
    await expect(page).toHaveURL(index);
  });

  test(`every ${lang} study has a translation and accurate source metadata`, async ({ page }) => {
    await page.goto(index);
    const links = page.locator('main li a');
    await expect(links).toHaveCount(6);
    const routes = await links.evaluateAll((anchors) =>
      anchors.map((a) => a.getAttribute('href')!),
    );
    for (const path of routes) {
      expect(path.startsWith(index)).toBe(true);
      const slug = path.slice(index.length, -1);
      const project = projects.find((item) => item.slug === slug);
      const repository =
        project?.repo ??
        (project?.href.startsWith('https://github.com/') ? project.href : undefined);
      await page.goto(path);
      const ld = JSON.parse(await page.locator('script[type="application/ld+json"]').innerText());
      const workType = repository ? 'SoftwareSourceCode' : 'CreativeWork';
      const schema = ld['@graph'].find((n: { '@type': string }) => n['@type'] === workType);
      const breadcrumb = ld['@graph'].find(
        (n: { '@type': string }) => n['@type'] === 'BreadcrumbList',
      );
      expect(schema).toBeTruthy();
      expect(breadcrumb.itemListElement).toHaveLength(3);
      expect(schema.inLanguage).toBe(lang === 'pt' ? 'pt-BR' : 'en');
      expect(schema['@type']).toBe(workType);
      expect(schema.codeRepository).toBe(repository);
      expect(new URL(schema.url).pathname).toBe(path);
      if (repository)
        await expect(page.locator(`main a[href="${repository}"]`).first()).toBeVisible();
      await page.locator(`nav a[lang="${other}"]`).click();
      await expect(page).toHaveURL((other === 'pt' ? '/pt/' : '/') + 'projects/' + slug + '/');
      await expect(page.locator(`nav a[lang="${lang}"]`)).toHaveAttribute('href', path);
    }
  });
}
