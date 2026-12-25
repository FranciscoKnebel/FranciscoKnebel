# Camada de borda no Cloudflare (`franciscoknebel.com`)

Este guia documenta a migração de DNS para o Cloudflare e a aplicação das regras versionadas em `infra/cloudflare/`.

## 1. Migração de DNS (Umbler -> Cloudflare)

Hoje o DNS de `franciscoknebel.com` responde pela Umbler apontando diretamente para o GitHub Pages, o que causa falha de certificado TLS em `https://www.franciscoknebel.com/`, ausência de cabeçalhos de segurança e cache curto (`max-age=600`) em `/_astro/`.

1. Crie a zona `franciscoknebel.com` no Cloudflare (plano Free).
2. Importe e confira todos os registros DNS antes da troca de nameservers:
   - Registros `A` no apex (`@`) para os 4 IPs do GitHub Pages (`185.199.108.153`, `185.199.109.153`, `185.199.110.153`, `185.199.111.153`) com **Proxy ativado** (nuvem laranja).
   - Registro `CNAME` `www` -> `franciscoknebel.com` com **Proxy ativado** (nuvem laranja).
   - Registros de e-mail (`MX`, `TXT` SPF/DKIM/DMARC) com **DNS only** (nuvem cinza), sem alteração.
3. No registrador do domínio, substitua os nameservers da Umbler pelos dois nameservers fornecidos pelo Cloudflare e aguarde a ativação da zona.
4. Em **SSL/TLS -> Overview**, selecione **Full (strict)**.
5. No GitHub (Settings -> Pages), mantenha **Enforce HTTPS** ativado para o domínio `franciscoknebel.com`.

## 2. Redirecionamento HTTPS + apex (`infra/cloudflare/https.json`)

Em **Rules -> Redirect Rules**, crie uma regra dinâmica reproduzindo [https.json](../infra/cloudflare/https.json):

- **When incoming requests match (Custom filter expression)**:
  ```text
  (not ssl and http.host in {"franciscoknebel.com" "www.franciscoknebel.com"}) or (http.host eq "www.franciscoknebel.com")
  ```
- **Type**: Dynamic
- **Expression**: `concat("https://franciscoknebel.com", http.request.uri.path)`
- **Status code**: `301`
- **Preserve query string**: marcado (obrigatório para não perder `?utm_...`)
- **Importante (evitar redirecionamento em 2 saltos)**: em **SSL/TLS -> Edge Certificates**, deixe **Always Use HTTPS** desativado, pois a Redirect Rule acima já converte `http://`, `http://www.` e `https://www.` em um único salto `301` diretamente para `https://franciscoknebel.com`. Se o Always Use HTTPS ficar ativo junto com a regra, `http://www.franciscoknebel.com/...` passa a fazer 2 saltos (`-> https://www. -> https://`) e o `npm run verificar:https` acusa divergência.

## 3. Cabeçalhos de segurança e CSP (`infra/cloudflare/headers.json`)

Em **Rules -> Transform Rules -> Modify Response Header**, crie uma regra reproduzindo [headers.json](../infra/cloudflare/headers.json):

- **Expression**: `(http.host eq "franciscoknebel.com")`
- Defina os 6 cabeçalhos exatos listados em `infra/cloudflare/headers.json`:
  - `Strict-Transport-Security`
  - `X-Content-Type-Options`
  - `Referrer-Policy`
  - `Permissions-Policy`
  - `X-Frame-Options`
  - `Content-Security-Policy` (inclui `'wasm-unsafe-eval'` para a busca local Pagefind e endpoints do Google Analytics sob consentimento).

## 4. Cache imutável de 1 ano (`infra/cloudflare/cache.json`)

Em **Caching -> Cache Rules**, crie uma regra reproduzindo [cache.json](../infra/cloudflare/cache.json):

- **Expression**: `(http.host eq "franciscoknebel.com" and starts_with(http.request.uri.path, "/_astro/"))`
- **Cache eligibility**: Eligible for cache
- **Edge TTL**: Ignore cache-control header and use this TTL -> `31536000` (1 ano)
- **Browser TTL**: Override origin and use this TTL -> `31536000` (1 ano)

Em **Rules -> Transform Rules -> Modify Response Header**, adicione a regra [asset-headers.json](../infra/cloudflare/asset-headers.json). Use a expressão do arquivo e selecione **Set static** para definir `Cache-Control` como `public, max-age=31536000, immutable` nas respostas 200, 206 e 304 de `/_astro/`. A [transformação de resposta](https://developers.cloudflare.com/rules/transform/response-header-modification/) define o cabeçalho enviado ao navegador depois que o Cloudflare aplica a regra de cache da borda.

## 5. Alinhamento de privacidade e crawlers de IA

1. **Cloudflare Web Analytics**: deixe **desativado** para o domínio (evita injeção automática de `static.cloudflareinsights.com/beacon.min.js` antes do consentimento e conflito com a CSP).
2. **Scrape Shield -> Email Address Obfuscation**: deixe **desativado** (o contato `contato@franciscoknebel.com` é público e o botão de cópia + triagem funcionam diretamente sem reescrita do proxy).
3. **AI Crawl Control / `robots.txt`**: mantenha a política versionada em [robots.txt](../public/robots.txt):
   - Crawlers de treinamento bloqueados: `GPTBot`, `ClaudeBot`, `Google-Extended`, `CCBot`, `Bytespider`.
   - Crawlers de busca e citação permitidos junto com `/llms.txt`: `OAI-SearchBot`, `PerplexityBot`, `Claude-SearchBot`.

## 6. Verificação somente leitura pós-aplicação

Use o commit que o workflow Deploy Portfolio publicou, com a árvore de trabalho limpa e Node 24. Confira se `git rev-parse HEAD` corresponde ao valor de `build-revision` no HTML publicado. O build local usa o SHA e a data desse commit para reproduzir a marca de revisão e os PDFs. Se o GA4 já estiver ativo, use também o mesmo ID conforme o [guia de analytics](analytics.md).

```sh
npm ci
npm run verificar:https
npm run verificar:cabecalhos
BUILD_REVISION="$(git rev-parse HEAD)" npm run build
npm run verificar:publicacao
```
