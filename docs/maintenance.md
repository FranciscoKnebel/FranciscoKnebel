# Portfolio maintenance

The [profile README](../README.md) and the bilingual Astro site share this repository. English lives at `/` and Portuguese at `/pt/`. GitHub Pages serves the static output from `dist/`. A normal build uses the committed data and images. It needs no credentials.

## Run the site

Use Node.js 24 with npm and Python 3.12 to match CI. Run commands from the repository root.

```sh
npm ci
npm run dev
```

For local search or the exact Pages output, run `npm run build` followed by `npm run preview`. Astro generates HTML, social images, icons, BibTeX and the two PDF files. Pagefind then indexes the generated HTML. The development server alone does not generate the index. Keep `dist/` out of Git.

## Change content

| Change                                          | Edit                                                                                                                         | Check                                                                                                                                        |
| ----------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------- |
| Biography, navigation and labels                | [ui.json](../src/data/ui.json)                                                                                               | Update both languages. Check the home page at 320 px.                                                                                        |
| Employment                                      | [experiences.json](../src/data/experiences.json)                                                                             | Use plain text in each CV `summary`. The longer `description` can include reviewed links. Check both roles at Dawntech after a title change. |
| Community, research interests and profile links | [groups.json](../src/data/groups.json), [interests.json](../src/data/interests.json), [social.json](../src/data/social.json) | Keep labels and destinations aligned with the README.                                                                                        |
| Featured projects                               | [projects.json](../src/data/projects.json)                                                                                   | Keep the external `href`, add a separate `repo` if needed and match the study slug.                                                          |
| Case studies                                    | [studies](../src/content/studies/)                                                                                           | Use the same filename in `en/` and `pt/`. Include a title, summary and sources for technical claims.                                         |
| Publication corrections                         | [publications-meta.json](../src/data/publications-meta.json)                                                                 | Use a normalized title as the key. Confirm links, article type, authors and the BibTeX export.                                               |
| CV selection and layout                         | [cv.ts](../src/lib/cv.ts), [CvPage.astro](../src/components/CvPage.astro), [PDF endpoint](../src/pages/cv/%5Bfile%5D.pdf.ts) | Review both screen versions and print previews. Check each PDF page for clipping and missing glyphs.                                         |

A study named `en/example.md` and its companion `pt/example.md` produce `/projects/example/` and `/pt/projects/example/`. The collection checks translation pairs. Adding a study to the index does not require adding a featured row. Update the expected collection size in the [project tests](../tests/projects.spec.ts) if the set changes.

For a new route, register it in the [route source](../src/lib/routes.ts), which feeds the language pairs, canonical and `hreflang` links, the [sitemap endpoint](../src/pages/sitemap.xml.ts) and `/llms.txt`. Then check [language paths](../src/lib/i18n.ts) and [page metadata](../src/layouts/Layout.astro). Privacy uses different slugs in each language. Search and the 404 page stay out of the sitemap and the search index. Mark repeated controls with `data-pagefind-ignore`. If the domain changes, update both CNAME files, the site setting, robots.txt, links and tests together.

## Validate a change

```sh
npx --no-install playwright install chromium
npm run format:check
npm run lint
npm run check
python3.12 -m unittest discover -s scripts -p 'test_*.py'
npm run build
npm run validate:html
npx --no-install playwright test
git diff --check
```

On Linux, Playwright may also need its system dependencies. The [quality workflow](../.github/workflows/quality.yml) uses `playwright install --with-deps chromium`. The shorter `npm test` command rebuilds the site before running Playwright. The Python tests use local fixtures and the standard library. Run `actionlint` when editing workflows.

The quality job uploads the PDFs together as the `cv` artifact and runs Lighthouse with [the repository budgets](../lighthouserc.json). For a manual review, use the following checks.

1. Navigate by keyboard in both themes. Check the skip link, mobile menu, Escape key, focus and section anchors. Switch languages from a study and from the home page.
2. Confirm that Analytics starts off. Analytics only loads when the build sets `PUBLIC_GA_MEASUREMENT_ID`, and consent is tested on the canonical origin. Enable and revoke it on the privacy page. Search queries should stay in the browser even after opt-in.
3. Filter publications by author, year and type. Compare a citation with `/publications.bib`. Search for `gemeos` in Portuguese and `twins` in English.
4. Disable JavaScript. Check the menu, project links, publications, search shortcuts and PDF downloads. Print the CV in each language and check the two A4 pages.
5. Open `/404.html`, `/sitemap.xml`, `/sitemap-index.xml`, `/og-image.png` and `/og-image.pt.png`. Check both links back to the home page on the 404.

## Refresh data

### Publications

[Update Publications](../.github/workflows/publications.yml) runs Saturdays at 09:00 UTC or manually on `main`. The optional `SCRAPER_API_KEY` enables ScraperAPI. To run a live refresh locally, work on a branch and use a separate Python environment.

```sh
python3.12 -m venv "$HOME/.venvs/franciscoknebel-scholar"
source "$HOME/.venvs/franciscoknebel-scholar/bin/activate"
python -m pip install -r scripts/requirements-scholar.txt
python scripts/scrape-scholar.py
npx --no-install prettier --write src/data/publications.json
git diff -- src/data/publications.json
```

The scraper checks the full response before replacing [the snapshot](../src/data/publications.json). If a work disappears, compare the title with the Scholar profile and check for a rename, a failed request or an incomplete response. Keep the last valid file while investigating. For a confirmed rename, reconcile the snapshot and the metadata key together. Keys use NFC normalization, lower case, trimmed ends and single spaces. The site applies overrides when building the catalog.

### GitHub activity

[Update Profile Metrics](../.github/workflows/metrics.yml) runs Sundays at 06:00 UTC or manually on `main`. The calendar actions use the repository secret `METRICS_TOKEN`. The public summary uses the job's GitHub token. To refresh just that summary locally, run `node scripts/update-github.mjs`, format [github.json](../src/data/github.json) and review the diff. A local `GITHUB_TOKEN` is optional.

The language ranking counts public, non-fork repositories by primary language. The workflow stages the summary and the light and dark 3D calendars. The history calendar is also used by the README. Both refresh workflows serialize writes to `main` and need repository contents write access. Keep credentials in Actions secrets or your process environment.

[Links](../.github/workflows/links.yml) runs Mondays at 07:00 UTC or on demand. It tolerates HTTP 403, 429 and 999 because some destinations block automated traffic. Check questionable external links manually.

## Deploy and recover

[Deploy Portfolio](../.github/workflows/deploy.yml) checks out `main` after a qualifying push, a successful refresh on `main` or a manual dispatch. The build needs read access to contents and Pages. Only the deployment job needs Pages write access and an identity token. The verification job uses read access to check the exact revision recorded by the build.

The [verifier](../scripts/verify-production.mjs) checks revision markers, languages, canonical URLs, sitemap entries, PDF downloads, social images, Pagefind indexes and the bibliography. It retries while Pages propagates the build. A failed verification can occur after the new site is already live.

To rehearse against a local build, start the preview in one terminal.

```sh
BUILD_REVISION="$(git rev-parse HEAD)" npm run build
npm run preview -- --host 127.0.0.1 --port 4322
```

In a second terminal at the same commit, run the following command and stop the preview when finished.

```sh
PUBLIC_SITE_URL=http://127.0.0.1:4322 EXPECTED_REVISION="$(git rev-parse HEAD)" node scripts/verify-production.mjs
```

To verify production manually, omit `PUBLIC_SITE_URL` and set `EXPECTED_REVISION` to the full SHA from the deployed checkout. If the check fails, compare the build revision with the live HTML, inspect the failing route and check the deploy logs. For a regression, open a revert PR against current `main`, preserving subsequent unrelated changes. After merge, confirm the new deployment and repeat the affected checks.
