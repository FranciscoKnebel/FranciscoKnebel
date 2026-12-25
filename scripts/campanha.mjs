import config from '../astro.config.mjs';
import { buildCampaignUrl, campaignPages, media, sources } from '../src/lib/campaigns.ts';
import { pagePath } from '../src/lib/routes.ts';

const args = process.argv.slice(2).map((arg) => arg.trim().toLowerCase());
const usage = `npm run --silent campanha -- <idioma> <página> <origem> <mídia>

Idioma    en, pt
Página    ${campaignPages.join(', ')}
Origem    ${sources.join(', ')}
Mídia     ${media.join(', ')}

Exemplo   npm run --silent campanha -- pt cv linkedin social`;

if (args.length === 1 && (args[0] === '--help' || args[0] === '-h')) {
  console.log(usage);
} else {
  const url =
    args.length === 4
      ? buildCampaignUrl(config.site, args[0], args[1], args[2], args[3], pagePath)
      : null;
  if (!url) {
    console.error('Use apenas os valores permitidos pela allowlist abaixo.\n\n' + usage);
    process.exitCode = 1;
  } else {
    console.log(url);
  }
}
