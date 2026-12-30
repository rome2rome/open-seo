# Search Atlas Clone — функционален клон върху OpenSEO

> Branch: `searchatlas-clone` · база: `main` (OpenSEO fork `rome2rome/open-seo`, upstream `every-app/open-seo`)
> Спецификация: [`docs/searchatlas/spec.md`](docs/searchatlas/spec.md) · План: `.hermes/plans/2026-12-30_204510-searchatlas-clone.md`
> Език на продукта: английски · Език на този документ: български

## 1. Какво е това

Това е **функционален клон на Search Atlas** (searchatlas.com), реализиран като разширение на
съществуващия OpenSEO fork, а не като greenfield проект. Идеята е да покрием диференциращите
модули на Search Atlas по **публично документиран модел** — LLM Visibility (multi-engine GEO/AEO),
OTTO fix препоръки, Content Genius, Atlas Agent action-plan и white-label отчети — върху вече
готовата платформа на OpenSEO (keyword research, rank tracking, site audits, backlinks, AI
visibility с LiteScrape provider, MCP server, agent chat, reports).

**Източник на спецификацията:** пасивно reverse engineering на публични ресурси —
маркетинг страниците на searchatlas.com (23 страници, запазени в `docs/searchatlas/pages/`),
публичните Next.js chunks на `dashboard.searchatlas.com` (`docs/searchatlas/ui-map.md`) и
публичната MCP документация (`docs/searchatlas/mcp-notes.md`). Синтезираната спецификация е в
`docs/searchatlas/spec.md` (канонични факти в §0, модули в §1–§7, изключено в §8).

**Какво НЕ е това:** не е копие на кода, текстовете или брандинга на Search Atlas. Няма
SearchAtlas код, няма тяхно лого/име в продукта, няма техен trademark. Виж §6 (легални бележки).

**Какво е новото спрямо upstream `main`:** 22 commit-а на branch `searchatlas-clone`
(`git log --oneline main..HEAD`), организирани в 6 модула (фази 2–6 от плана) + deploy/документация.

---

## 2. Архитектура — какво добавя branch-ът

Всичко е в съществуващия стек: TypeScript (TanStack Start/React), drizzle-orm (SQLite по подразбиране,
опционален Postgres), vitest, Playwright, MCP server в `/mcp`, LiteScrape/Scrappa/DataForSEO/Cloro
като външни provider-и, OpenRouter-compatible LLM (env-gated).

### 2.1 Multi-engine AI Visibility

Разширява съществуващия `ai-visibility` модул с втори provider за отговори на AI търсачки.

- **LiteScrape provider** — 4 engines: `chatgpt`, `gemini`, `google_ai_overview`, `google_ai_mode`
  (`src/server/features/ai-visibility/providers/litescrape.ts`, `LITESCRAPE_AI_ENGINES`).
- **Scrappa provider** — `/llm-answers/multi` в един call обслужва 6 engines:
  `chatgpt`, `gemini`, `google_ai_mode`, `google_ai_overview`, `naver`, `brave`
  (`src/server/lib/scrappa/llmAnswers.ts`, `SCRAPPA_LLM_ENGINES`; provider:
  `src/server/features/ai-visibility/providers/scrappa.ts`). `naver` и `brave` са
  **само-Scrappa** engines (`aiEngineIsScrappaOnly` в `src/shared/ai-visibility.ts`);
  за останалите 4 Scrappa е per-engine fallback.
- **Tracker колони за naver/brave** — `ai_trackers.naver` и `ai_trackers.brave` в
  `src/db/ai-visibility.schema.ts` и PG варианта, с миграции
  `drizzle/sqlite/0097_rare_toro.sql` (SQLite) и `drizzle/pg/0075_petite_tyger_tiger.sql` (Postgres).
- **Routing** — `src/server/lib/provider-access.ts` + `providers/search.ts`; `AI_VISIBILITY_PROVIDER`
  не се пренаписва, а се разширява с per-engine избор. Engine, който не може да се обслужи за
  държавата, пада само със своя запис, без таксуване.
- **Engine матрица** — `AI_VISIBILITY_ENGINE_MATRIX` в
  `src/server/features/ai-visibility/services/aiVisibilityWinback.ts` (engine → provider → providers).

### 2.2 Brand mention + citation scoring

- `src/server/features/ai-visibility/services/brandScoring.ts` (+ `.test.ts`):
  `normalizeHost`, `extractCitedDomains`, `visibilityScore`; заедно със съществуващия
  `aiVisibilityMatching.ts` дава canonical brand/citation оценка (domain-suffix защита,
  word-boundary brand match, dedup/order на цитираните домейни, 0–100 visibility score).
- Консумират се от collection/runs услугите (`aiVisibilityCollection.ts`, `aiVisibilityRuns.ts`,
  `aiVisibilityCost.ts`) и от UI екрана.

### 2.3 Citation win-back UI

- `src/server/features/ai-visibility/services/aiVisibilityWinback.ts` (+ `.test.ts`):
  `citationWinback`, `summarizeEngineMatrix` — сравнява previous vs latest run и връща изгубени
  citations по prompt/engine, плюс engine × prompt матрица.
- UI: `src/routes/_app/p/$projectId/ai-visibility/prompts/$promptId.tsx` (Winback панел) и
  `src/routes/_app/p/$projectId/ai-visibility/index.tsx` (матрица/score изгледи).

### 2.4 OTTO-lite: fix препоръки и fix-pack

- `src/server/features/audit/fixRecommendations.ts` + `fixRecommendationTemplates.ts`
  (+ `.test.ts`): pure map върху **реалните** issue типове от `src/shared/audit-issues.ts` →
  `{priority, instruction, fixTemplate(page)}`, неизвестен тип се пропуска грациозно.
- `src/server/features/audit/services/fixPacks.ts` (+ `.test.ts`): `buildFixPack`,
  `renderFixPackMarkdown`, `renderFixPackJson` — per audit run, "Top fixes first".
- `src/server/features/audit/services/fixPackExport.ts`: `getFixPack`, `exportFixPack`,
  `handleFixPackDownload`; използва се от server функциите за download.
- UI: `src/client/features/audit/results/OttoRecommendationsView.tsx` +
  `fixPackView.ts` (audit detail → OTTO Recommendations tab с "Export fix pack").
- MCP: `audit_top_fixes` в `src/server/mcp/tools/site-audit-tools.ts`, регистриран в
  `src/server/mcp/catalog.ts`.

### 2.5 Content Genius-lite

- `src/server/features/content/` — нова feature директория:
  - `briefs.ts` (+ `.test.ts`): SERP skeleton от top-10 органични резултати (LiteScrape
    `POST /api/google/search`), H1/H2 кандидати по честота, entities, target word count;
    gated LLM обогатяване през `src/server/lib/openrouter.ts` (липсващ ключ → feature е
    изключена с ясно съобщение, не грешка).
  - `coverage.ts` (+ `.test.ts`): `scoreCoverage` — покритие brief ↔ markdown статия (H2
    нормализирано съвпадение, entities, дължина).
  - `articles.ts` (+ `.test.ts`): `generateArticle` по brief.
  - `serpSource.ts`: споделен `createContentSerpSource` (DRY между MCP и agent tool).
- UI: `src/routes/_app/p/$projectId/content-brief.tsx` (Content Brief екран) +
  `src/client/features/content/ContentBriefView.tsx`, `ContentArticlePanel.tsx`,
  `briefView.ts`; server функции в `src/serverFunctions/content.ts`
  (`generateContentBrief`, `generateContentArticle`).
- MCP: `content_brief` в `src/server/mcp/tools/content-brief-tools.ts` (регистриран в
  `catalog.ts`), с `includeArticle=true` за драфт + coverage.

### 2.6 Atlas Agent (persona + action plan)

- Persona: `src/server/features/agent/instructions.ts` — "SEO action plan in plain words,
  the most important fix first", четейки данните на проекта.
- Tools: `src/server/features/agent/actionPlanTools.ts` (`audit_top_fixes`, `content_brief`
  вътре в chat, със същия spend accounting), свързани в `tools.ts`.
- Структуриран план: `src/shared/agentActionPlan.ts` (`actionPlanSchema`, `buildActionPlan`,
  `parseActionPlan`, `renderActionPlanBlock`), capture в
  `src/server/features/agent/actionPlanCapture.ts` и `turnModel.ts`, интеграция в `runAgent.ts`.
- UI: `src/client/features/agent/ActionPlanCard.tsx` + `Conversation.tsx` — approve бутон
  ("You approve changes") генерира fix-pack през `exportAuditFixPack` (фаза 3).
- E2E: `tests/searchatlas-agent-plan.spec.ts`.
- Visibility данните продължават да идват от съществуващите `ai-visibility-tools`
  (`get_ai_visibility_results`, `get_ai_visibility_trend` и т.н.), използвани от agent-а.

### 2.7 White-label брандинг

- `src/server/features/reports/branding.ts` (+ `.test.ts`) — резолюция на брандинг от
  settings → env default (`APP_TITLE`, `APP_LOGO_URL`, `APP_ACCENT`) → OpenSEO default.
- `src/server/features/reports/sharePage.tsx` и `reportSocialImage.tsx` вече не хардкодват
  "- OpenSEO" при конфигуриран бранд.
- Settings UI: `src/client/features/settings/BrandingSettings.tsx` в
  `src/routes/_app/settings/index.tsx`; server функция `src/serverFunctions/branding.ts`.

### 2.8 Weekly report секции

- `src/server/features/weekly-report/weeklyReportVisibility.ts` — AI visibility trend секция
  (score/mention trend за седмицата от запазени runs; чисто "not tracked" състояние при липса).
- `src/server/features/weekly-report/weeklyReportFixes.ts` — top fixes секция от последния
  завършен audit (чрез fix рекомендациите).
- Обединени в `weeklyReportContent.ts` (+ `weeklyReportFormat.ts`).

### 2.9 Файлова карта (най-важните нови/променени пътища)

| Модул                      | Основни пътища                                                                                                                                                                                                       |
| -------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| AI Visibility multi-engine | `src/server/lib/scrappa/llmAnswers.ts`, `src/server/features/ai-visibility/providers/scrappa.ts`, `src/server/lib/provider-access.ts`, `drizzle/sqlite/0097_rare_toro.sql`, `drizzle/pg/0075_petite_tyger_tiger.sql` |
| Brand/citation scoring     | `src/server/features/ai-visibility/services/brandScoring.ts`                                                                                                                                                         |
| Citation win-back          | `src/server/features/ai-visibility/services/aiVisibilityWinback.ts`, `src/routes/_app/p/$projectId/ai-visibility/prompts/$promptId.tsx`                                                                              |
| OTTO fix packs             | `src/server/features/audit/fixRecommendations.ts`, `src/server/features/audit/services/fixPacks.ts`, `fixPackExport.ts`, `src/client/features/audit/results/OttoRecommendationsView.tsx`                             |
| Content Genius-lite        | `src/server/features/content/{briefs,coverage,articles,serpSource}.ts`, `src/serverFunctions/content.ts`, `src/routes/_app/p/$projectId/content-brief.tsx`                                                           |
| Atlas Agent                | `src/server/features/agent/{instructions,actionPlanTools,actionPlanCapture,turnModel,runAgent}.ts`, `src/shared/agentActionPlan.ts`, `src/client/features/agent/ActionPlanCard.tsx`                                  |
| Branding                   | `src/server/features/reports/branding.ts`, `sharePage.tsx`, `reportSocialImage.tsx`, `src/client/features/settings/BrandingSettings.tsx`                                                                             |
| Weekly report              | `src/server/features/weekly-report/{weeklyReportVisibility,weeklyReportFixes,weeklyReportContent}.ts`                                                                                                                |
| RE артефакти               | `docs/searchatlas/{spec,feature-map,ui-map,mcp-notes}.md`, `docs/searchatlas/pages/*.md`, `scripts/searchatlas/{fetch_pages,extract_routes}.py`                                                                      |

---

## 3. Env (ключови променливи)

Пълният шаблон е `deploy/standalone/.env.example`. Стойности се задават локално — **никога не
се commit-ват**. Долната таблица показва само имената и ролята им.

| Променлива                                  | Роля / поведение                                                                                                                                                                                                                                                 |
| ------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `LITESCRAPE_API_KEY`                        | Ключ за LiteScrape (organic SERP, ChatGPT, Gemini, AI Overview, AI Mode). Без него тези пътища са недостъпни.                                                                                                                                                    |
| `SCRAPPA_API_KEY`                           | Ключ за Scrappa (`/llm-answers/multi`, `/ubersuggest/*`). Носи `naver`/`brave` и per-engine fallback за 4-те LiteScrape engines.                                                                                                                                 |
| `SERP_PROVIDER`                             | При `litescrape` research SERP-овете минават през LiteScrape. Празно → default provider-ът на инсталацията.                                                                                                                                                      |
| `AI_VISIBILITY_PROVIDER`                    | Основен provider за AI visibility; при `scrappa` се включва multi-engine матрицата. Не изключва per-engine fallback-а.                                                                                                                                           |
| `BACKLINKS_PROVIDER`                        | При `scrappa` — backlinks summary/rows/referring domains.                                                                                                                                                                                                        |
| `KEYWORD_VOLUME_PROVIDER`                   | При `scrappa` — volume/CPC/difficulty.                                                                                                                                                                                                                           |
| `OPENROUTER_API_KEY`                        | **Gated** LLM за Content Genius (brief enrichment, article) и Agent LLM стъпки. **Без OpenRouter акаунт:** сложи ключа на LiteScrape + редовете долу → LLM-ът върви през `/api/chatgpt/chat/completions` (проверено live: article 13.4k chars, coverage 89/100). |
| `OPENROUTER_BASE_URL` / `OPENROUTER_MODEL`  | За LiteScrape: `https://api.litescrape.com/api/chatgpt` + `chatgpt`. (Празно → OpenRouter default; при custom base URL app-ът чисти OpenRouter-only полета — виж `src/server/lib/openrouter.ts`.)                                                                |
| `APP_TITLE`                                 | Бранд заглавие по подразбиране (share page, og/twitter title). Празно → OpenSEO стойност.                                                                                                                                                                        |
| `APP_LOGO_URL`                              | https URL или път на сайта за логото на share страниците и social изображенията.                                                                                                                                                                                 |
| `APP_ACCENT`                                | Hex цвят за акцента на share страниците/social изображенията.                                                                                                                                                                                                    |
| `AUTH_MODE`                                 | `password` (email/парола, първият посетител става админ) или `local_noauth` (само за частни мрежи).                                                                                                                                                              |
| `BETTER_AUTH_URL`                           | Публичният URL на инсталацията (при `AUTH_MODE=password`).                                                                                                                                                                                                       |
| `PORT`                                      | Порт на app-а. За тази инсталация/сервиз: **8125** (по подразбиране в шаблона — 3001).                                                                                                                                                                           |
| `DATAFORSEO_API_KEY` / `TREG_API_TOKEN`     | SEO данни (keyword, backlink, rank, audit). Виж `docs/DATAFORSEO_API_KEY.md`.                                                                                                                                                                                    |
| `STORAGE_ACCESS_KEY` / `STORAGE_SECRET_KEY` | Собствени storage credentials (налазват се преди първи старт).                                                                                                                                                                                                   |
| `CRAWLER_ACCESS_SECRET`                     | Опционален, 32+ случайни знака; криптира запазени Shopify crawler подписи.                                                                                                                                                                                       |

---

## 4. Стартиране

### 4.1 Dev (локално)

Спазвай `docs/LOCAL_DEVELOPMENT.md`:

```sh
corepack enable
pnpm install --frozen-lockfile
pnpm run db:migrate:local      # веднъж за нова локална база
cp .env.example .env.local     # попълни .env.local (AUTH_MODE=local_noauth за dev)
pnpm run dev                   # vite dev
```

За тази инсталация `.env` (в корена) е попълнен с реални ключове (не е в git); `PORT` там е
зададен за сервиза на порт **8125**. Ако ползваш `.env.local`, `LOCAL_DEVELOPMENT.md` е
каноничният източник за реда на променливите и auth режимите.

### 4.2 Standalone (Docker Compose)

Репото има готов standalone път — **не се измислят нови команди**, ползвай
[`docs/SELF_HOSTING_DOCKER.md`](docs/SELF_HOSTING_DOCKER.md) и `deploy/standalone/`:

```sh
export COMPOSE_FILE=deploy/standalone/compose.yaml
# deploy/standalone/.env: STORAGE_SECRET_KEY, AUTH_MODE, BETTER_AUTH_URL, PORT, ключовете
docker compose up -d
docker compose logs -f init
```

- `deploy/standalone/compose.yaml` публикува `127.0.0.1:${PORT:-3001}:80` — с `PORT=8125`
  app-ът е на `http://localhost:8125`.
- `deploy/standalone/Dockerfile`, `init.sh`, `run.sh`, `nginx.conf`, `compose.build.yaml`,
  `compose.migrate.yaml` са наличните файлове за този режим; `pnpm build:standalone` е
  скриптът за prebuilt/standalone пакета.
- След промяна на env: `docker compose up -d --force-recreate init web crawl-gateway`
  (виж "Enable features" в `SELF_HOSTING_DOCKER.md`).

### 4.3 Проверки

```sh
pnpm test
pnpm types:check
pnpm check
pnpm test:e2e -- tests/searchatlas-agent-plan.spec.ts
curl -s -o /dev/null -w "%{http_code}\n" http://localhost:8125    # очаквано: 200
```

---

## 5. Разлики от оригинала

### 5.1 Какво НЕ е клонирано в v1 (съзнателно извън обхват)

Причини: липса на OAuth app credentials и данни за рекламните/локалните акаунти, обем и
YAGNI, както и легалната граница на пасивния RE (`docs/searchatlas/spec.md` §8, план risk #7).

| Изключено                                                                                                                             | Причина                                                                                                                                        |
| ------------------------------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------- |
| Smart Ads / OTTO PPC / Meta Ad Studio (Google Ads кампании, бюджети, RSA копи, negative keywords)                                     | Нужни са Google Ads/Meta app credentials и ad-account данни, които нямаме.                                                                     |
| GBP Galactic автоматизация (AI review отговори, publish/unpublish, citations NAP подавания, heatmap snapshots)                        | Нужни са Google Business Profile OAuth + платени citation мрежи; остават само read-only GBP tools (`src/server/mcp/tools/local-seo-tools.ts`). |
| Website Studio (AI site/landing builder, custom домейни/SSL, CDN publishing, lead forms)                                              | Хостинг/CDN/домейн инфраструктура + YAGNI.                                                                                                     |
| Social Hub (scheduling, AI captions/images, publishing)                                                                               | Няма social OAuth в v1.                                                                                                                        |
| Cloud Stack / Signal Genesys / Press Releases / Digital PR                                                                            | Платени placement мрежи и inbox OAuth; публично документирани само `cs_create`/`cs_build`.                                                     |
| LinkLab publisher marketplace, Authority Building като отделен surface                                                                | Четем backlink данни през `backlink-provider.ts`; не управляваме marketplace.                                                                  |
| OTTO install/diagnostics, schema deploy, pixel, CMS push                                                                              | Audit-ът ни е crawl-and-report; fix-овете излизат като fix-pack за човек (фаза 3), не се пише по клиентски сайтове.                            |
| 220–500 tool breadth, 21 namespace-а, `/mcp/lite/`, community endpoint, per-product JWT auth                                          | Пазим един `/mcp` endpoint + OAuth/API key и растем само по фазите.                                                                            |
| AI visibility sentiment analysis, Fact Check, Agent Analytics, пълен Prompt Simulator, Answer Engine Insights / Prompt Volumes, QUEST | Не са в плана — backlog, не се обещават в UI.                                                                                                  |
| Content Genius SCHOLAR 12-дименсионен grader, 15+ microagents, Topical Maps, CMS publishing, Brand Vault                              | v1 proxy е brief + coverage + article; не се твърди SCHOLAR паритет.                                                                           |
| Report Builder AI Storytelling, Portfolio Summary, 40+ source матрица, full-report-v2                                                 | Weekly report секциите (visibility trend + top fixes) са v1 обхватът.                                                                          |
| White-label client portals, branded dashboards, host swapping, Universal Credits / HDC billing UI                                     | v1 брандира share страница + social image + report heading; няма собствена валутна система (съществуващият `researchSpend.ts` метринг остава). |
| GSC 15+ report страници, Site Explorer ad/competitor страници, keyword gap, brand radar, 3D crawl визуализация, email alerts          | Наблюдавани в техните routes, но извън шестте клонирани модула.                                                                                |

### 5.2 Engine матрица: нашите 6+4 срещу техните 9 платформи

SearchAtlas Pro рекламира **9 платформи**: ChatGPT, Gemini, Google AI Mode, Copilot, Perplexity,
Claude, Muse, DeepSeek, Grok (`docs/searchatlas/pages/pricing.md`).

Какво реално се serve-ва в този клон:

| Engine                                        | Provider(и) в клона                                                             | Бележка                                                                                                                                         |
| --------------------------------------------- | ------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------- |
| ChatGPT                                       | LiteScrape (основен), Scrappa (fallback/матрица)                                | —                                                                                                                                               |
| Gemini                                        | LiteScrape (основен), Scrappa (fallback/матрица)                                | —                                                                                                                                               |
| Google AI Overviews                           | LiteScrape (основен), Scrappa (fallback/матрица)                                | —                                                                                                                                               |
| Google AI Mode                                | LiteScrape (основен), Scrappa (fallback/матрица)                                | —                                                                                                                                               |
| Naver                                         | Scrappa (само)                                                                  | Ново в този branch (`ai_trackers.naver`).                                                                                                       |
| Brave                                         | Scrappa (само)                                                                  | Ново в този branch (`ai_trackers.brave`).                                                                                                       |
| Claude, Perplexity                            | DataForSEO LLM Responses API (съществуващ provider) / Cloro, ако е конфигуриран | Не са LiteScrape/Scrappa engines; остават през съществуващите provider-и.                                                                       |
| **Copilot, Perplexity-on-demand, Muse, Grok** | **не се serve-ват** от LiteScrape/Scrappa в v1                                  | Документирано ограничение (spec.md §0.2, план risk #3); engine, който не може да се обслужи, връща явна unsupported грешка, не silent fallback. |

Т.е. нашата матрица е **4 LiteScrape + 6 Scrappa (вкл. naver/brave) = 6 уникални engines** в
AI_VISIBILITY_ENGINE_MATRIX, плюс съществуващите DataForSEO/Cloro покрития — срещу техните 9
(без Copilot, Muse, Grok, DeepSeek). Sentiment, SoV API tool и разширени QUERY изгледи остават backlog.

---

## 6. Легални бележки

- **Само функционалност.** Клонира се _функционалност и структура_ по публично документиран
  модел (маркетинг страници, публични JS chunks, публична MCP документация). Не се копира код,
  не се копират текстове/маркетинг копи, не се копира дизайн pixel-по-pixel (UI е inspired-by).
- **Без trademark и брандинг.** Името и логото на Search Atlas не влизат в продукта; брандът е
  собствен и конфигурируем (`APP_TITLE`/`APP_LOGO_URL`/`APP_ACCENT`, Settings → Branding).
  Имената на новите MCP tools (`audit_top_fixes`, `content_brief`) са наши, не техни — публично
  документирани техни имена не се използват и не се измислят.
- **Пасивно RE.** Reverse engineering-ът беше само публични HTTP GET-ове на маркетинг страници,
  публични статични chunks и публична помощ/документация. Без автентикация, без login опити,
  без сканиране и без load test на searchatlas.com (spec.md ground rules).
- **ToS на Google при scraping.** Всички Google SERP/AI данни се вземат през LiteScrape/Scrappa/
  DataForSEO API-та (платени трети страни), а не чрез директен scraping на Google. При добавяне
  на нов provider или live call спазвай ToS на Google и на съответния provider, и не пускай
  заобикалящи защитите им заявки.
- **Лиценз на основата.** OpenSEO fork-ът остава под собствената си лиценз/условия в репото;
  този документ не променя лиценза на проекта.

---

## 7. Състояние и верификация

- Branch `searchatlas-clone`, 22 commit-а над `main` (+ docs/spec фаза 0), последен HEAD при
  писането: `1be57805` (`feat(weekly-report): visibility + fixes sections`).
- Acceptance gate на плана: `pnpm test`, `pnpm types:check`, `pnpm check`,
  `pnpm test:e2e -- tests/searchatlas-agent-plan.spec.ts` (виж §4.3).
- Пълната спецификация и доказателствата за RE: `docs/searchatlas/spec.md`,
  `docs/searchatlas/feature-map.md`, `docs/searchatlas/ui-map.md`, `docs/searchatlas/mcp-notes.md`.
