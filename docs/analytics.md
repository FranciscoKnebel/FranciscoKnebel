# Analytics (GA4) com consentimento prévio e campanhas UTM

O site é publicado com o Google Analytics **desativado por padrão**. Sem a variável de ambiente pública `PUBLIC_GA_MEASUREMENT_ID`, o build não inclui o banner de consentimento, nem o módulo de coleta, nem qualquer referência a `googletagmanager.com`.

## 1. Arquitetura privacy-first

- **Consentimento básico real**: antes do aceite ou após recusa/revogação, zero requisições são feitas a `googletagmanager.com` / `google-analytics.com` e zero cookies `_ga*` são gravados.
- **Sem sinais de anúncio**: apenas `analytics_storage` recebe `granted` após aceite; `ad_storage`, `ad_user_data` e `ad_personalization` permanecem `denied`.
- **Ordem do `gtag`**: `gtag('set', config)` é chamado antes de `gtag('js', new Date())` e `gtag('config', id, config)` usa `send_page_view: false`, disparando um único `page_view` controlado com URL canônica, `site_language` e `content_group`.
- **Expiração e revogação**: a escolha expira após 180 dias em `localStorage`; os cookies `_ga*` têm limite de 90 dias (`cookie_update: false`) e são removidos na revogação (sincronizada entre abas via `storage`, `pageshow` e `visibilitychange`).
- **Exclusão de páginas privadas**: `/search/`, `/pt/search/` e `404.html` (`noindex`) nunca carregam GA4.
- **Zero PII**: nenhum e-mail, termo de busca nem texto digitado no construtor de contato é enviado ao Analytics.

## 2. Configuração manual no painel do GA4

Antes de ativar `PUBLIC_GA_MEASUREMENT_ID` em produção:

1. Acesse a propriedade GA4 do fluxo web `https://franciscoknebel.com` (ex.: `G-80D0XB0GGG` ou novo fluxo).
2. Em **Fluxos de dados -> Web -> Medição otimizada (Enhanced Measurement)**: **desligue completamente** (evita `page_view` duplicado, captura automática de formulários e cliques externos não controlados).
3. Em **Coleta e modificação de dados -> Coleta de dados**:
   - Desligue **Google Signals**;
   - Desligue **Coleta de dados fornecidos pelo usuário**;
   - Desligue **Personalização de anúncios**.
4. Em **Fluxos de dados -> Redigir dados (Data redaction)**: ative o **descarte automático de e-mails**.
5. Em **Retenção de dados**: configure **2 meses**.
6. Em **Definições personalizadas -> Dimensões personalizadas** (escopo **Evento**), cadastre:
   - `site_language`
   - `link_position`
   - `selected_topic`
   - `selected_project`
   - `citation_format`
7. Em **Eventos principais (Key events)**, marque ou pré-cadastre `email_click` (opcionalmente contando `Uma vez por sessão`).
8. Em **Links de produtos -> Links do Search Console**, vincule a propriedade de domínio `franciscoknebel.com` ao fluxo da Web.
9. No GitHub do repositório (**Settings -> Secrets and variables -> Actions -> Variables**), crie a **Repository Variable** `PUBLIC_GA_MEASUREMENT_ID` com o ID `G-...` e dispare o workflow `Deploy Portfolio`.

## 3. Campanhas UTM fechadas

Apenas os valores da allowlist em [campaigns.ts](../src/lib/campaigns.ts) são aceitos na atribuição. Para gerar URLs padronizadas localmente:

```sh
npm run --silent campanha -- --help
npm run --silent campanha -- pt cv linkedin social
npm run --silent campanha -- en projects github profile
```

## 4. Conferência final após ativar `PUBLIC_GA_MEASUREMENT_ID`

1. Use uma cópia limpa do commit publicado pelo Deploy Portfolio. Confira o SHA com a meta tag `build-revision` do site e substitua o ID de exemplo pelo mesmo ID configurado no GitHub.
   ```sh
   npm ci
   BUILD_REVISION="$(git rev-parse HEAD)" PUBLIC_GA_MEASUREMENT_ID=G-XXXXXXXXXX npm run build
   npm run verificar:publicacao
   ```
2. Em janela anônima (sem bloqueador de anúncios):
   - Recuse o banner -> confirme zero requisições para `googletagmanager.com` e zero cookies `_ga*`.
   - Feche todas as janelas anônimas para descartar a recusa. Em uma nova sessão anônima, abra a URL gerada por `npm run --silent campanha -- pt cv linkedin social` e clique em **Aceitar**. Confirme em Tempo real exatamente 1 `page_view` com URL canônica, `content_group`, `site_language` e origem/mídia.
   - Teste `email_copy`, `email_click` e `contact_draft_copy`.
   - Reabra **Preferências de cookies** no rodapé, clique em **Revogar**, recarregue a página e confirme remoção dos cookies `_ga*` e ausência de novas requisições.
