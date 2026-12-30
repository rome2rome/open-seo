# SearchAtlas Clone — Authoritative Build Spec (Phases 2–6)

> Task **P0.5** output. This is the single build contract for Phases 2–6 of the
> SearchAtlas clone in `/root/open-seo-analysis` (branch `searchatlas-clone`).
> It consolidates three passive-RE artefacts produced on 2026-12-30:
>
> - `docs/searchatlas/feature-map.md` — product features/metrics/limits, every claim cited to
>   `docs/searchatlas/pages/*.md` (23 public marketing pages).
> - `docs/searchatlas/ui-map.md` — 36 extracted routes + 29 labels from public Next.js chunks,
>   plus the 430-pattern route inventory from the public `_buildManifest.js`
>   (evidence: `/root/reverse-skill/work/searchatlas-clone/evidence/E-01-chunks.md`).
> - `docs/searchatlas/mcp-notes.md` — their public MCP connectivity/auth/scopes and a
>   32-row equivalent-tool comparison against our server.
>
> **Ground rules.** Cloning is functional/structural only: no SearchAtlas code, copy, or
> branding enters the product (own brand, configurable in Phase 6). Reverse engineering was
> passive: public HTTP GETs of marketing pages, public static JS chunks, and public help/docs.
> No authenticated request, login attempt, scan, or load test. Where public docs do not state
> a fact it is marked **[unverified]** and must not be invented.

---

## 0. Known corrections and canonical facts (must be honoured by all phases)

1. **`src/routes/_app/ai.tsx` is “Agent setup” (MCP setup), NOT LLM Visibility.** Our LLM
   Visibility UI lives at
   `src/routes/_app/p/$projectId/ai-visibility.tsx` (layout),
   `src/routes/_app/p/$projectId/ai-visibility/index.tsx` (tracking),
   `src/routes/_app/p/$projectId/ai-visibility/research.tsx` (research), with prompt pages
   `src/routes/_app/p/$projectId/ai-visibility/prompts/$promptId.tsx` and
   `src/routes/_app/p/$projectId/prompt-explorer.tsx`. Any P2.3 UI work goes to those files,
   not to `_app/ai.tsx`.
2. **Pricing page is canonical over the LLM Visibility landing page.** Pro tier is
   **GBP 25 / HDC 30** (Growth is **GBP 10 / HDC 15**; Starter 0; Agency 100) —
   `feature-map.md` §Cross-cutting model, verified against `pages/pricing.md`. The landing page’s
   “Starter 1 provider” vs pricing “1 project, 2 providers, 500 credits” is resolved in favour of
   the pricing page (`pages/llm-visibility.md`, `pages/pricing.md`). Agency’s
   “LLM Visibility projects 1,000,000” row is a **page-typo risk**, not a benchmark
   (`pages/pricing.md` as recorded in `feature-map.md`).
3. **Their public MCP base is `https://mcp.searchatlas.com/mcp/`** — Streamable HTTP + SSE,
   **trailing slash required**, 40 requests/minute; ChatGPT uses `/api/v1/mcp`, scoped catalogs
   `/mcp/{namespace}/`, lite `/mcp/lite/`, community `/api/v1/mcp/community`. Auth is OAuth 2.1,
   `X-API-KEY` for the public endpoint, JWT bearer for namespace-scoped endpoints
   (`mcp-notes.md` §1.1–1.2). **The only publicly documented tool names are
   `otto_find_project_by_hostname`, `cs_create`, `cs_build`.** Public docs never enumerate the
   catalog (only “over 220” then “roughly 500 tools”); **do not invent SearchAtlas tool names**
   — any new tool name in this clone is _ours_, defined in this spec (`mcp-notes.md` §1.3, §4).

### 0.1 Plan limits (verified against pricing page)

| Limit                            | Starter $99/mo                      | Growth $199/mo                            | Pro $399/mo         | Agency from $999/mo   |
| -------------------------------- | ----------------------------------- | ----------------------------------------- | ------------------- | --------------------- |
| Universal Credits                | 50,000/mo                           | 120,000/mo                                | 400,000/mo          | 1,000,000+/mo         |
| Projects                         | 1                                   | 2                                         | 4                   | 10+                   |
| Sites powered by OTTO            | 1                                   | 2                                         | 4                   | 10                    |
| Tracked keywords                 | 2,000                               | 3,500                                     | 6,000               | 50,000                |
| OTTO + Site Audit crawl capacity | 50,000 pages                        | 100,000 pages                             | 10,000,000 pages    | 100,000,000 pages     |
| LLM Visibility projects          | 1                                   | 2                                         | 4                   | 1,000,000 (typo risk) |
| AI Visibility credits            | 500                                 | 3,500                                     | 20,000              | 50,000                |
| LLM Visibility queries           | not listed                          | 100                                       | 100                 | 250                   |
| AI platforms                     | 1 project, 2 providers, 500 credits | ChatGPT, Gemini, Google AI Mode, DeepSeek | 9 platforms (below) | same 9                |
| Meta + Google Ad Studios         | Not included                        | Included                                  | Included            | Included              |
| GBP                              | 3                                   | 10                                        | 25                  | 100                   |
| HDC (Hyperdrive Credits)         | 0                                   | 15                                        | 30                  | 100                   |
| White-label delivery             | Not included                        | Not included                              | Included            | Included              |
| Portfolio operations             | Not included                        | Not included                              | Not included        | Included              |

Source: `pages/pricing.md` via `feature-map.md` §Cross-cutting model. Billing framing for the
clone: a single shared Universal-Credits-equivalent pool debiting audits, content, keyword
tracking, AI visibility, publishing and agent runs; **5 UC per rank refresh**
(`pages/pricing.md`; `feature-map.md` implementation note 1). Our existing internal metering
lives in `src/server/billing/researchSpend.ts` and `src/server/lib/litescrape/metered.ts`
(`billed: true` only) — no new currency system is built in v1.

### 0.2 AI engine matrix (the defining P2.2 fact)

- **SearchAtlas Pro advertises 9 platforms:** ChatGPT, Gemini, Google AI Mode, Copilot,
  Perplexity, Claude, Muse, DeepSeek, Grok (`pages/pricing.md`; `feature-map.md` §LLM Visibility).
  Growth advertises 4: ChatGPT, Gemini, Google AI Mode, DeepSeek; Starter is “1 project,
  2 providers, 500 credits”.
- **Our current engine union** (`src/shared/ai-visibility.ts`): `chatgpt`, `gemini`,
  `google_ai_overview`, `google_ai_mode`, `claude`, `perplexity` — 6 engines. `claude` and
  `perplexity` are flagged as `AiModelApiEngine` (DataForSEO live LLM responses).
- **LiteScrape serves exactly four engines today:**
  `chatgpt`, `gemini`, `google_ai_overview`, `google_ai_mode`
  (`src/server/features/ai-visibility/providers/litescrape.ts`, set `LITESCRAPE_AI_ENGINES`).
- **Scrappa `/llm-answers/*` family covers the extra engines**; exact endpoint paths and
  payload shapes **must be discovered in P2.2** (via the `scrappa-search` skill /
  `mcp__scrappa__search_endpoints` query “llm answers”) and are marked **TBD-P2.2** here.
  Do not guess paths. If discovery shows Scrappa does not serve Copilot/Claude/Grok/DeepSeek/
  Muse, the matrix stays at the four LiteScrape engines plus existing DataForSEO/Cloro
  coverage, and the limitation is documented per plan risk #3.

Engine gap vs SearchAtlas’s 9: **Copilot, Muse, DeepSeek, Grok** have no dedicated engine
today. Copilot/DeepSeek/Grok/Muse become P2.2 provider targets _if_ Scrappa serves them.

---

## 1. Module (a) — LLM Visibility multi-engine

### 1.1 Features (cited)

- Track brand mentions, source citations/exact cited URLs, mention order (1st/2nd/last),
  sentiment polarity + recommendation score, share of voice, competitor visibility
  (`pages/llm-visibility.md`).
- Engines: ChatGPT, Gemini, Perplexity, Microsoft Copilot, Google AI Mode; comparison also
  names Claude (`pages/llm-visibility.md`); pricing adds Muse, DeepSeek, Grok to Pro’s 9
  (`pages/pricing.md`).
- Query research: normalized clusters, automated informational + buyer prompts
  (`pages/llm-visibility.md`).
- Per-query exploration filters: date range, topics, visibility scores, funnel stage,
  citations found, search volume, platforms; visibility score rank, share-of-voice rank,
  sentiment trends by platform, citation sources, competitor comparisons
  (`pages/llm-visibility.md`).
- **Answer Engine Insights / Prompt Volumes** (buyer need, funnel stage, keyword mapping,
  which prompts competitors own) and **QUEST** (questions/sources/publishers behind AI
  answers; domains → outreach targets) (`pages/features.md`).
- Actionability: competitor visibility >25% higher on a query triggers
  refresh/create/strengthen-entity recommendation and can dispatch on-page entity updates,
  schema improvements and authority signals into OTTO’s queue in one click
  (`pages/llm-visibility.md`).
- Data refreshed **daily** (`pages/llm-visibility.md`).
- UI tabs observed in their public chunk `3zhz1k69g1ene.js`: **Summary, Visibility, Sentiment,
  Topics & Queries, Prompt Simulator, Agent Analytics, Fact Check**; product copy uses both
  “LLM Visibility” and “AI Visibility” (`ui-map.md` §2.4; evidence `E-01-chunks.md`).
- Cleaned-up limits: AI visibility credits 500/3,500/20,000/50,000; queries
  –/100/100/250; projects 1/2/4/1,000,000-typo (`pages/pricing.md`).

### 1.2 Our existing coverage (exact paths)

| Area                                   | Repo path                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                 | Notes                                                                                                                |
| -------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------- |
| Feature home                           | `src/server/features/ai-visibility/`                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                      | Providers, repositories, services                                                                                    |
| Providers                              | `providers/litescrape.ts` (4 engines), `providers/dataforseo.ts` (Claude/Perplexity model API), `providers/cloro.ts`, `providers/search.ts` (provider interface + routing), `providers/aiEvidence.ts`, `providers/dataforseoEvidence.ts`                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                  | `AI_VISIBILITY_PROVIDER` in `deploy/standalone/.env.example`; provider access in `src/server/lib/provider-access.ts` |
| Services (27 non-test; 46 incl. tests) | `services/aiVisibilityMatching.ts` (`ownedAiDomain`, `aiMentionSpans`, `aiBrandNames`, `matchAiBrand`, `aiPromptIsBranded`), `aiVisibilityTrend.ts` (`loadAiTrend`, `loadAiTrendBreakdown`), `aiVisibilityExport.ts`, `scheduledAiVisibility.ts`, `aiVisibilityCollection.ts`, `aiVisibilityConfiguration.ts`, `aiVisibilityResults.ts`, `aiVisibilityRuns.ts`, `aiVisibilityCost.ts`, `aiVisibilityBilling.ts`, `aiVisibilitySchedule.ts`, `aiPromptResearch.ts`, `aiPromptSuggestions.ts`, `aiPromptAnswers.ts`, `aiResearchKeywords.ts`, `AiVisibilityService.ts`, `aiVisibilityMarket.ts`, `aiVisibilityRetention.ts`, `aiVisibilitySetup.ts`, `aiVisibilityState.ts`, `aiVisibilityStorage.ts`, `websiteTrackingSetup.ts`, `aiVisibilityErrors.ts`, `aiVisibilityMutation.ts`, `aiVisibilityRunOutcome.ts`, `aiVisibilityAnswers.ts` | Brand matching already partially exists — extend, don’t duplicate (DRY)                                              |
| Persistence                            | `repositories/AiVisibilityRepository.ts`, `aiVisibilityResultRepository.ts`, `aiVisibilityTrendRepository.ts`, `aiVisibilityConfigurationRepository.ts`, `aiVisibilityRetentionRepository.ts`; schema `src/db/ai-visibility.schema.ts`                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                    | —                                                                                                                    |
| Shared model                           | `src/shared/ai-visibility.ts`                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                             | `AiEngine` = 6 engines, labels, `AI_PROMPT_LIMIT` 1000 / 300 with model-API engines, `AI_RECORD_COST_USD`            |
| Prompt explorer                        | `src/server/features/ai-search/services/promptExplorer.ts`, `access.ts`; `src/routes/_app/p/$projectId/prompt-explorer.tsx`                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                               | —                                                                                                                    |
| UI (the real LLM Visibility)           | `src/routes/_app/p/$projectId/ai-visibility.tsx`, `ai-visibility/index.tsx`, `ai-visibility/research.tsx`, `ai-visibility/prompts/$promptId.tsx`                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                          | **Not** `_app/ai.tsx` (that is Agent setup)                                                                          |
| MCP tools                              | `src/server/mcp/tools/ai-visibility-tools.ts` — `get_ai_visibility_tracker`, `save_ai_visibility_tracker`, `run_ai_visibility_check`, `get_ai_visibility_run`, `get_ai_visibility_results`, `get_ai_visibility_answer`, `get_ai_visibility_sources`, `get_ai_visibility_trend`, `export_ai_visibility_data`, `generate_ai_visibility_prompts`, `research_ai_visibility_prompts`, `estimate_ai_visibility_cost`, `complete_ai_research_setup`, `set_ai_visibility_schedule`; `explore-prompt.ts` (`explore_prompt`); `ai-visibility-output-schemas.ts`                                                                                                                                                                                                                                                                                     | 14 visibility tools                                                                                                  |
| Metering                               | `src/server/lib/litescrape/metered.ts`, `pricing.ts`; `src/server/features/ai-visibility/services/aiVisibilityBilling.ts`, `aiVisibilityCost.ts`                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                          | Count only `billed: true`                                                                                            |
| Capture/export helpers                 | `aiVisibilityExport.ts` (pattern for P3.2 export), `scheduledAiVisibility.ts` (daily cadence exists)                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                      | —                                                                                                                    |

### 1.3 Gaps to build

| Gap                                                                                                                                                               | Plan task                                                                                                                                                                                                                      | Acceptance criteria                                                                                                                                                                                                                                                                                                                                                                                                        |
| ----------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Canonical brand-mention + citation scoring module (`normalizeHost`, `hostMatchesDomain`, `brandRegex`, `mentionsBrand`, `extractCitedDomains`, `visibilityScore`) | **P2.1** — create `src/server/features/ai-visibility/services/brandScoring.ts` + `brandScoring.test.ts`; extend `aiVisibilityMatching.ts` only for what is missing                                                             | 11 explicit asserts from the plan pass (domain-suffix attack, inflection, substring-in-word, Bulgarian brand text, scheme-URL extraction dedup/order, empty→0, 2/3→67); `pnpm vitest run src/server/features/ai-visibility/services/brandScoring.test.ts` green; no duplicated matching logic                                                                                                                              |
| Extra engines via Scrappa `/llm-answers/*`                                                                                                                        | **P2.2** — create `src/server/lib/scrappa/llmAnswers.ts` + test, `src/server/features/ai-visibility/providers/scrappa.ts` + test; extend `src/server/lib/provider-access.ts`; document env in `deploy/standalone/.env.example` | Fixture tests pass with **0 live calls**; `llmAnswers` client mirrors `lib/litescrape/{client,serp,serp-mapper}` + `metered`/`billed` accounting; provider exposes engine matrix; per-engine routing via `provider-access.ts` without overwriting `AI_VISIBILITY_PROVIDER`; unserved engine returns explicit unsupported error, never silent fallback; exact Scrappa endpoints documented from P2.2 discovery, not guessed |
| Engine matrix + citation win-back UI (Summary/Visibility style), citation-gap list, SoV/competitor comparison view, prompt simulator-lite                         | **P2.3** — modify `src/routes/_app/p/$projectId/ai-visibility/index.tsx` (and layout/components per existing pattern); modify `src/server/mcp/tools/ai-visibility-tools.ts` only if a new tool is required                     | Engine × prompt matrix renders; trend reuses `aiVisibilityTrend.ts`; cited domains list + “wins back the citations you lose” (citations lost vs previous run) implemented; `pnpm test` shows no regression vs P1.2 baseline; manual smoke: 1 prompt × 2 engines on project `sergentmajorbulgaria.com` stores results and computes scores                                                                                   |
| Daily refresh + schedule consistency                                                                                                                              | existing `scheduledAiVisibility.ts` / `set_ai_visibility_schedule` reused                                                                                                                                                      | No new service required; spec accepts existing daily schedule as fulfillment                                                                                                                                                                                                                                                                                                                                               |
| Out of scope for Phase 2 (flagged backlog, not silently promised)                                                                                                 | —                                                                                                                                                                                                                              | **Sentiment scoring/trends**, **Fact Check**, **Agent Analytics**, **QUEST/Answer Engine Insights** full surfaces are backlog unless explicitly scheduled; if included, they get their own tasks. Do not claim them in UI.                                                                                                                                                                                                 |

### 1.4 LiteScrape / Scrappa endpoints serving this module

- **LiteScrape** (`https://api.litescrape.com`, Bearer auth; `POST`):
  - ChatGPT — `/api/chatgpt/chat/completions` body `{model:"chatgpt", messages:[{role:"user", content:prompt}]}`
  - Gemini — `/api/google/gemini` body `{prompt, hl, include_citations:true}`
  - Google AI Overview — `/api/google/ai-overview` body `{q, gl, hl}`
  - Google AI Mode — `/api/google/ai-mode` body `{q, gl, hl}`
- **Scrappa** (`https://scrappa.co/api`, `X-API-KEY` header): `/llm-answers/*` family for
  extra engines — **exact endpoints TBD-P2.2** (discover, do not guess). Existing Scrappa
  client plumbing: `src/server/lib/scrappa/{client,dispatch,backlinks,keywords,pricing,sources,mappers}.ts`.

---

## 2. Module (b) — OTTO fix packs

### 2.1 Features (cited)

- Autonomous technical/on-page SEO engine: scans the site, deploys fixes, verifies they held,
  keeps monitoring; **every change can be rolled back**; approval mode before changes go live
  (`pages/otto-seo.md`, `pages/otto-pixel.md`, `pages/features.md`).
- Fix types stated: title tags, meta descriptions, structured data/schema (FAQ, product),
  canonical tags, internal links, entity/semantic terms, on-page content, original content
  publishing, GBP management (posts, review replies, Q&A) (`pages/otto-pixel.md`,
  `pages/otto-seo.md`).
- Deployment channels (their product): OTTO Pixel JS snippet, Cloudflare Worker, native CMS
  connector, WordPress plugin (`pages/otto-seo.md`, `pages/otto-pixel.md`).
- Site Auditor: crawls technical/content/indexability/performance issues; weekly crawls;
  groups issues by severity; GSC/GA4 prioritization; issue reports state what broke, why it
  matters, next steps; health score 0–1,000; re-crawl every 7 days by default
  (`pages/site-auditor.md`, `pages/features.md`).
- On-Page Audit: compares a page with top-ranking content on content score, technical score,
  domain rating, linking domains; content length comparison; focus/suggested terms; page
  structure suggestions; meta/schema checks (`pages/on-page-audit-tool.md`).
- NEXT framing: “the most important fix first”, ranked by the customers each fix could bring
  in; approve → execute; re-check 7–14 days later; list refreshes every 24 hours
  (`pages/next.md`).
- Marketing claim: “99% of the manual work” automated; +67 median keywords gained per site
  after OTTO fixes (`pages/otto-seo.md`, `pages/features.md`).
- **v1 boundary (mcp-notes §3 item 8):** we do **not** deploy code, Cloudflare Workers,
  pixels, or write to customer CMS/sites. Fix output ships as a **fix pack for a human to
  apply** (markdown + JSON). OTTO Pixel / CMS push / schema deploy / install diagnostics are
  deliberately out of v1.

### 2.2 Our existing coverage (exact paths)

| Area                   | Repo path                                                                                                                                                                                                                                                   | Notes                                                                                                                                                                    |
| ---------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| Audit feature          | `src/server/features/audit/AuditScratchpad.ts`, `scratchpad-sql.ts`                                                                                                                                                                                         | Per-audit crawl scratchpad (Durable Object; frontier, links, mirrors, broken links, orphan pages)                                                                        |
| Issue registry         | `src/shared/audit-issues.ts`                                                                                                                                                                                                                                | `AUDIT_ISSUE_TYPES` — **31 real issue types** each with `severity` (critical/warning/info), `title`, `explanation`, `howToFix`; `getIssueDescriptor()`; `AuditIssueType` |
| Repositories           | `repositories/AuditRepository.ts`, `auditIssueWrites.ts`, `auditPageWrites.ts`, `auditResultsQueries.ts`, `auditSummaryQueries.ts`, `auditScheduleQueries.ts`, `CrawlerCredentialRepository.ts`                                                             | `auditResultsQueries` exposes per-issue-type counts; `auditIssueWrites` derives severity from registry                                                                   |
| Services               | `services/AuditService.ts`, `AuditResultsService.ts`, `auditSchedule.ts`, `scheduledSiteAudits.ts`, `audit-capacity.ts`, `auditReconciler.ts`, `firstAuditEmails.ts`, `CrawlerCredentialService.ts`, `shopifySignature.ts`                                  | Scheduled weekly audits + capacity tiers already exist                                                                                                                   |
| Schema                 | `src/db/audit.schema.ts` (`audit_issues`, `audit_pages`)                                                                                                                                                                                                    | Issue rows carry `issueType`, `severity`                                                                                                                                 |
| MCP tools              | `src/server/mcp/tools/site-audit-tools.ts` — `run_site_audit`, `get_audit_status`, `get_audit_issues` (each issue carries `how_to_fix`), `get_audit_pages`, `get_audit_lighthouse`; `site-audit-cleanup-tools.ts` — `list_site_audits`, `delete_site_audit` | `get-report-format.ts` + `src/server/mcp/report-format.md` define output conventions                                                                                     |
| UI                     | `src/routes/_app/p/$projectId/audit/index.tsx`, `src/routes/_app/p/$projectId/audit/issues/$resultId.tsx`                                                                                                                                                   | Audit overview + issue detail; no OTTO tab yet                                                                                                                           |
| Related export pattern | `src/server/features/ai-visibility/services/aiVisibilityExport.ts`                                                                                                                                                                                          | Reuse format pattern for fix-pack export                                                                                                                                 |

### 2.3 Gaps to build

| Gap                                                                                            | Plan task                                                                                                                             | Acceptance criteria                                                                                                                                                                                                                                                                                                                                                      |
| ---------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| Priority-ranked fix recommendation map over **all 31** real issue types in `AUDIT_ISSUE_TYPES` | **P3.1** — create `src/server/features/audit/fixRecommendations.ts` + `.test.ts` (pure map)                                           | Each registered `AuditIssueType` maps to `{priority: 1\|2\|3, instruction, fixTemplate(page)}`; unknown type → graceful skip (no crash, no new enum); priority = severity × impact, prioritizing pages with traffic/importance when GSC/audit data available (else severity × affected-page count); one test case per issue type + unknown case; no invented issue types |
| Fix-pack generator + export (markdown + JSON)                                                  | **P3.2** — create `src/server/features/audit/services/fixPacks.ts` + `.test.ts`; use `aiVisibilityExport.ts` pattern                  | Per audit run, generates ranked fix pack: per page what to change, proposed value from `fixTemplate`, why, priority; emits “Top fixes first” order; fixture audit-run test green; deterministic output                                                                                                                                                                   |
| MCP tool `audit_top_fixes`                                                                     | **P3.3** — modify `src/server/mcp/tools/site-audit-tools.ts` + test; register in `src/server/mcp/catalog.ts`                          | TDD failing-then-passing test; returns top-N fixes for a run; output follows `get-report-format.ts` convention; catalog entry present; existing audit tool tests still green                                                                                                                                                                                             |
| OTTO Recommendations tab + export UI                                                           | **P3.4** — audit detail screen (`p/$projectId/audit/index.tsx` or discovered project audit route) + new component by existing pattern | Prioritized list renders; “Export fix pack” button downloads P3.2 output; link/CTA into Phase 5 approve flow; manual smoke on fixture audit; `pnpm test` no regression                                                                                                                                                                                                   |
| Fix application / rollback / pixel / CMS deploy                                                | —                                                                                                                                     | **Explicitly out of v1** (mcp-notes §3 item 8). No write-back to customer sites in this clone.                                                                                                                                                                                                                                                                           |

### 2.4 LiteScrape / Scrappa endpoints serving this module

- **None required for issue detection** — audits use our own crawler and `src/shared/audit-issues.ts`.
- Optional on-page comparison uses **LiteScrape** `POST /api/google/search`
  `{q, gl, hl, device, num≤10, pages≤3}` → `organic_results[]` (title, link, snippet), already
  wrapped by `src/server/lib/litescrape/serp.ts` / `fetchLitescrapeLiveSerp`.
- Optional keyword volume/backlinks (for impact prioritization) use existing **Scrappa**
  adapters in `src/server/lib/scrappa/{keywords,backlinks}.ts` behind `KEYWORD_VOLUME_PROVIDER`
  / `BACKLINKS_PROVIDER`.

---

## 3. Module (c) — Content Genius

### 3.1 Features (cited)

- Give it a keyword or URL → live SERP research → topical/knowledge graph → outline → draft →
  visuals/tables/schema → ready to publish (`pages/content-genius.md`).
- **Microagents:** 15+ specialized actions (switch POV, add a list, rephrase intro, improve
  clarity/UX) without prompt loops (`pages/content-genius.md`, `pages/features.md`).
- **SCHOLAR** grades content across 12 dimensions incl. factuality, information gain, entity
  score, query relevance, readability (`pages/features.md`, `pages/content-genius.md`).
- URL optimization: compare underperforming URL against live SERP, find structural gaps,
  rewrite around what Google rewards (`pages/content-genius.md`).
- Publishing to connected CMS with approval steps where the team sets them
  (`pages/features.md`).
- **Topical Maps:** one seed keyword → pillar + supporting clusters for country/language;
  entity-cluster outlines, schema, FAQs (`pages/features.md`, `pages/content-genius.md`).
- “Publication-ready articles in under 15 minutes” (`pages/content-genius.md`).
- UI routes observed: `/content/content-planner`, `/content/seo-content-assistant`,
  `/content/semantic-grader`, `/content/onpage-audit`, `/content/topical-maps`, `/content/quest`
  (+ public variants), labels “Content Genius”, “Content Assistant”, “Content Blueprints and
  GOLIATH”, “Content Decay Refresh” (`ui-map.md` §2.3–2.4).
- Their MCP scope `/mcp/content-genius/`: “40+ tools for AI content creation: article CRUD, AI
  generation pipeline, DKN management, topical maps, CMS publishing, semantic grading,
  Brand Vault management, project folders” (`mcp-notes.md` §1.3, table row 14).

### 3.2 Our existing coverage (exact paths)

| Area                                                                          | Repo path                                                                                                                                                                                                                | Notes                                                                                      |
| ----------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ | ------------------------------------------------------------------------------------------ |
| Content feature                                                               | **Does not exist** — no `src/server/features/content/` and no content route                                                                                                                                              | Confirmed `ls` failure; `ui-map.md` §4 marks Content Genius **Gap**                        |
| SERP research                                                                 | `src/server/lib/litescrape/serp.ts` (`litescrapeSerpChunks`, `fetchLitescrapeLiveSerp`), `serp-mapper.ts`, `client.ts`, `metered.ts`; `src/server/lib/organic-serps.ts`, `serp-provider.ts`                              | Top-10 organic SERP source for P4.1                                                        |
| LLM client                                                                    | `src/server/lib/openrouter.ts` (`getOpenRouterProvider`, `getAgentModel`, `getOptionalEnvValue("OPENROUTER_API_KEY"/"OPENROUTER_BASE_URL"/"OPENROUTER_MODEL")`); env vars documented in `deploy/standalone/.env.example` | LLM gate: missing key → feature disabled with clear message, not a crash                   |
| Feature gating / provider access                                              | `src/server/lib/featureFlags.ts`, `src/server/lib/provider-access.ts`, `src/server/lib/setup-status.ts`                                                                                                                  | Reuse for OPENROUTER gating                                                                |
| Keyword research                                                              | `src/server/features/keywords/` (repositories, services), `src/server/features/domain/services`; MCP `research-keywords.ts`, `get-serp-results.ts`, `get-suggested-keywords.ts`, `save-keywords.ts`                      | Keyword input + metrics                                                                    |
| Page research helpers                                                         | `src/server/mcp/tools/scrape-page-tool.ts`, `web-research-tools.ts`, `web-research-shared.ts`; feature `src/server/features/ai-search/services/promptExplorer.ts`                                                        | Reusable page/competitor reading                                                           |
| Project context                                                               | `src/server/features/project-context/`, MCP `project-context.ts`                                                                                                                                                         | Minimal “Brand Vault” substitute; structured Brand Vault is **backlog** (mcp-notes row 15) |
| CMS publishing / visual editor / Brand Vault / Topical Maps / Semantic Grader | none                                                                                                                                                                                                                     | Out of v1 scope unless explicitly scheduled; article output stays exportable text          |
| UI                                                                            | none                                                                                                                                                                                                                     | No `src/routes/_app/.../content` route                                                     |

### 3.3 Gaps to build

| Gap                                                                                                                             | Plan task                                                                                                                                                                                                                     | Acceptance criteria                                                                                                                                                                                                                                                                                                                                                                                                                                                                   |
| ------------------------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Content brief generator                                                                                                         | **P4.1** — create `src/server/features/content/briefs.ts` + `briefs.test.ts`                                                                                                                                                  | Input keyword + locale; pulls top-10 organic SERP (title + displayed_link + snippet) via `lib/litescrape/serp.ts`, calls LLM via `lib/openrouter.ts`; brief contains H1, H2 structure from competition, entities, target length; `OPENROUTER_API_KEY` (or base URL + key) missing → feature disabled with clear message, not a failure; stub-SERP + stub-LLM tests; 1 live smoke brief for “детски дрехи онлайн” shows real competing headings (budget ≤1 LiteScrape call ≈ $0.00015) |
| Coverage scoring (brief ↔ article)                                                                                              | **P4.2** — create `src/server/features/content/coverage.ts` + `coverage.test.ts`                                                                                                                                              | Pure function; article markdown vs brief → % coverage (H2 normalized matching, entity presence); markdown fixture tests pass                                                                                                                                                                                                                                                                                                                                                          |
| Article generation + MCP tool + UI                                                                                              | **P4.3** — create `src/server/features/content/articles.ts` (+test); new `src/server/mcp/tools/content-brief-tools.ts` modeled on `research-keywords.ts`, register in `src/server/mcp/catalog.ts`; UI form in project context | `content_brief` tool registered + tested; article generation green with stubs; `pnpm test` no regression; no CMS write/publish in v1 (human copies/export)                                                                                                                                                                                                                                                                                                                            |
| SCHOLAR 12-dimension grader, 15+ microagents, Topical Maps, QUEST, semantic grader, Brand Vault, Content Planner/CMS publishing | —                                                                                                                                                                                                                             | **Backlog / out of v1** unless separately scheduled; coverage score + brief are the v1 proxy. Do not claim SCHOLAR parity.                                                                                                                                                                                                                                                                                                                                                            |

### 3.4 LiteScrape / Scrappa endpoints serving this module

- **LiteScrape** `POST /api/google/search` body `{q, gl, hl, device, num≤10, pages≤3}` →
  `organic_results[]` (position, position_absolute, title, link, displayed_link, snippet).
  Wrapped by `src/server/lib/litescrape/serp.ts` (chunked, metered, `billed` accounting).
- **OpenRouter** (not LiteScrape/Scrappa) for brief/article generation:
  `src/server/lib/openrouter.ts`; `OPENROUTER_API_KEY`, `OPENROUTER_BASE_URL`,
  `OPENROUTER_MODEL` / `AGENT_MODEL`.
- Optional **Scrappa** keyword-volume adapter (`src/server/lib/scrappa/keywords.ts`) for
  keyword metrics in the brief; existing provider env `KEYWORD_VOLUME_PROVIDER=scrappa`.

---

## 4. Module (d) — Atlas Agent action-plan

### 4.1 Features (cited)

- Conversational AI SEO agent inside Search Atlas; runs work end to end “from strategy to live
  changes” across on-page, technical, local, content, authority, reporting, AI search
  visibility (`pages/atlas-agent.md`).
- Plain-language goals or pre-built **Playbooks**, user-created Playbooks; Advanced mode uses
  step-by-step approvals (`pages/atlas-agent.md`, `pages/features.md`).
- Decomposes goal → runs workflows → delivers deployable outputs with approval control;
  reports back on performance and triggers new workflows; carries context across requests
  (`pages/atlas-agent.md`).
- Example workflow “Fix critical on-page issues”: 18 pages in scope, titles/meta/headings,
  per-page actions, “Approve and execute workflows” (`pages/atlas-agent.md`).
- **NEXT** framing: daily check across GBP, search results, GSC, Analytics, website, AI
  answers; “the most important fix first”; ranked by potential customers; “Approve It” → Atlas
  Agent executes; “Not now” + reason suppresses the suggestion; re-check 7–14 days later;
  refresh every 24 h; nothing changes without approval (`pages/next.md`).
- Automation loop: Connect → Find → Plan → Execute → Verify → Self-heal with approval at
  Plan/Execute (`pages/features.md`).
- Their MCP exposes `/mcp/orchestrator/` (“routes requests to the appropriate scoped tool
  endpoint automatically”) and an agent API `https://agent.searchatlas.com/api/agent/orchestrator/`
  (`mcp-notes.md` table row 17). Public docs do **not** enumerate per-tool schemas.
- UI: `/ai-agent`, `/atlas-brain`, `/coworker`, `/task-v2`; default agent name “Atlas Agent”
  (`ui-map.md` §4). **`_app/ai.tsx` in our repo is the MCP/Agent setup page — not this chat.**

### 4.2 Our existing coverage (exact paths)

| Area                         | Repo path                                                                                                                                                                                                                      | Notes                                                                                      |
| ---------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ | ------------------------------------------------------------------------------------------ |
| Agent feature                | `src/server/features/agent/instructions.ts`, `tools.ts`, `runAgent.ts`, `AgentService.ts`, `AgentTurn.ts`, `AgentRepository.ts`, `chatStyle.ts`, `skills.ts`, `connectionTool.ts`, `suggestQuestion.ts`, `access.ts` (+ tests) | Chat infrastructure + tool loop already exist                                              |
| Agent UI                     | `src/routes/_app/agent.tsx` (chat); `src/routes/_app/ai.tsx` = **Agent setup / MCP setup**                                                                                                                                     | Do not confuse `ai.tsx` with LLM Visibility; P5.2 edits `agent.tsx`                        |
| LLM                          | `src/server/lib/openrouter.ts` (`getAgentModel`; env-gated; returns null without key)                                                                                                                                          | Agent LLM steps disabled without key                                                       |
| Tool implementations to wrap | `ai-visibility-tools.ts` (scores/results), `site-audit-tools.ts` (audit issues), `report-tools.ts` (reports)                                                                                                                   | P5.1 wraps visibility score, `audit_top_fixes`, `content_brief`                            |
| MCP exposure                 | Agent is **not** exposed as an MCP tool today; our MCP catalog in `src/server/mcp/catalog.ts` (106 entries: 102 tools + 4 legacy aliases across 57 non-test tool modules; 89 `.ts` files incl. tests)                          | No `/mcp/orchestrator/` equivalent; `mcp-notes.md` row 31 recommends keeping single `/mcp` |
| Report output format         | `src/server/mcp/report-format.md`, `src/server/mcp/tools/get-report-format.ts`                                                                                                                                                 | Plan output format convention for P5.2                                                     |

### 4.3 Gaps to build

| Gap                                                                                            | Plan task                                                                                                                                                                                                                                                       | Acceptance criteria                                                                                                                                                                                    |
| ---------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| SEO action-plan persona + agent tool wrappers                                                  | **P5.1** — modify `src/server/features/agent/instructions.ts` (persona: reads project data, plain-language SEO action plan, most important fix first) and `src/server/features/agent/tools.ts` (wrappers: visibility score, `audit_top_fixes`, `content_brief`) | `tools.test.ts` expanded with fixture-based wrapper tests (no live calls); `pnpm vitest run src/server/features/agent/tools.test.ts` passes; wrapper errors degrade gracefully                         |
| Structured action-plan output + approve flow                                                   | **P5.2** — modify `src/server/features/agent/runAgent.ts` (ordered fixes with impact/effort; follow `report-format.md`); modify `src/routes/_app/agent.tsx` (render plan + “You approve changes” → approve button generates P3.2 fix pack)                      | Unit test for plan format; manual smoke: “Защо сайтът ми губи трафик?” on project with fixture audit data → plan with concrete fixes; approve action produces fix pack via P3.2; no auto-apply to site |
| E2E spec                                                                                       | **P5.3** — create `tests/searchatlas-agent-plan.spec.ts` (existing Playwright config `tests/playwright.config.ts`)                                                                                                                                              | `pnpm test:e2e -- tests/searchatlas-agent-plan.spec.ts` passes                                                                                                                                         |
| MCP orchestrator tool, Playbooks store, Borg/Coworker, NEXT 24h scheduler, suppression reasons | —                                                                                                                                                                                                                                                               | **Out of v1** (no public tool schema; single `/mcp` retained per mcp-notes row 31). Do not invent `orchestrator_*` tool names.                                                                         |

### 4.4 LiteScrape / Scrappa endpoints serving this module

- No direct external AI endpoint in agent core — LLM via **OpenRouter**
  (`src/server/lib/openrouter.ts`; `OPENROUTER_API_KEY` / `OPENROUTER_BASE_URL` /
  `OPENROUTER_MODEL` / `AGENT_MODEL`). Tool wrappers call internal features (visibility,
  audit fix packs, content brief); the content brief tool transitively uses **LiteScrape**
  `POST /api/google/search` as in §3.4.

---

## 5. Module (e) — White-label branding

### 5.1 Features (cited)

- White-label across dashboards, reports and client portals: logo, colors, domain; “Reports
  with your logo, not ours (select plans)”; white-label across 50+ SEO and LLM capabilities;
  from Pro (`pages/features.md`, `pages/pricing.md`, `pages/report-builder.md`).
- UI labels observed: “White Label”, “White Label Dashboard”, “White label setup”, “Open
  White Label Setup”, “White-label dashboards and reporting”, route `/agency-settings`
  (`ui-map.md` §2.4, §4).
- Report Builder delivery: dashboards, PDFs, CSV exports, live links; scheduled
  weekly/monthly/quarterly; auto-refresh (`pages/report-builder.md`).
- White-label MCP caveat: OAuth opens `dashboard.searchatlas.com`; agency white-label login
  needs host substitution (`mcp-notes.md` §1.4). Not cloned (MCP host is ours).
- Plan gating: white-label only on Pro/Agency; client portals on Agency (`pages/pricing.md`).

### 5.2 Our existing coverage (exact paths)

| Area                       | Repo path                                                                                                                                                                                                                                        | Notes                                                                                                                                                            |
| -------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ | ---------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Share page (public report) | `src/server/features/reports/sharePage.tsx`                                                                                                                                                                                                      | **Hard-coded “OpenSEO”** in `<title>{title} - OpenSEO</title>`, `og:title`/`twitter:title` alt `- OpenSEO` (lines ~96, 195, 199) + `STYLES`; `sharePage.test.ts` |
| Social image               | `src/server/features/reports/reportSocialImage.tsx`                                                                                                                                                                                              | Local logo import `public/android-chrome-192x192.png?inline`; no white-label parameters                                                                          |
| Share routes               | `src/routes/r/$reportId.ts`, `src/routes/s/$token/index.ts`, `src/routes/s/$token/raw.ts`, `src/routes/s/$token/og[.]png.ts`; helpers `src/server/features/reports/shareAccess.ts`, `reportPreview.ts`, `reportGridData.ts`, `reportMapGrant.ts` | Tokenized public share already exists; tests `reportRoute.test.ts`, `shareImageRoute.test.ts`, `shareRawRoute.test.ts`                                           |
| Reports UI/services        | `src/routes/_app/p/$projectId/reports/index.tsx`, `reports/$reportId.tsx`, `reports/templates.tsx`; `src/server/features/reports/services/{ReportService,ReportRunService,ReportTemplateService}.ts`; repositories; schema                       | CRUD/templates/runs exist                                                                                                                                        |
| Settings                   | `src/routes/_app/settings.tsx`, `settings/index.tsx`, `settings/organization.tsx`; project settings `src/routes/_app/p/$projectId/settings.tsx`, `settings/{index,integrations,context}.tsx`                                                     | Closest existing surface for branding settings (organization settings)                                                                                           |
| MCP report tools           | `src/server/mcp/tools/report-tools.ts` (`save_report`, `list_reports`, `get_report`, `delete_report`), `report-template-tools.ts`, `report-sharing-tools.ts` (`set_report_sharing`), `get-report-format.ts`                                      | No branding parameter                                                                                                                                            |
| Billing/plan gate          | `src/server/features/billing/` (`researchSpend.ts`), `src/routes/_app/billing.tsx`                                                                                                                                                               | Existing plan/subscription surface                                                                                                                               |

### 5.3 Gaps to build

| Gap                                                                                      | Plan task                                                                                                                                                                                                                  | Acceptance criteria                                                                                                                                                                                                                                                                  |
| ---------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| White-label branding settings (APP_TITLE / logo / accent) via settings + env default     | **P6.1** — modify `src/server/features/reports/sharePage.tsx`, `reportSocialImage.tsx`; add branding settings following existing settings pattern in `src/routes/_app/settings/` (+ organization/project settings storage) | TDD: snapshot test of branded share page with custom title/logo/accent; default falls back to env (`APP_TITLE` etc.) and then current OpenSEO defaults; no hard-coded `- OpenSEO` in rendered output when custom brand configured; `pnpm vitest` targeted + full suite no regression |
| Brand domain on client portal / branded dashboards / white-label login host substitution | —                                                                                                                                                                                                                          | **Backlog / out of v1**. v1 covers report share page + social image + report email/heading branding only. Do not clone their login host swapping.                                                                                                                                    |
| Plan gating by Pro/Agency                                                                | optional                                                                                                                                                                                                                   | If added, gate via existing billing/plan helpers; default self-hosted build enables branding (do not require SearchAtlas-style plan).                                                                                                                                                |

### 5.4 LiteScrape / Scrappa endpoints serving this module

- **None** — static rendering/branding only. No external provider calls.

---

## 6. Module (f) — Weekly reports

### 6.1 Features (cited)

- Report Builder: combines SEO/content/local/portfolio data; modules rank tracking, GA4,
  GSC, GBP, backlinks, local visibility/heatmaps, content performance; connect sources,
  choose URLs/location/date range/comparison period, recipients/layout/cadence; delivery as
  dashboards, PDFs, CSV, live links; scheduled weekly/monthly/quarterly; auto-refresh
  (`pages/report-builder.md`).
- **Portfolio Summary™:** 0–100 score per account, buckets “Biggest Wins / Stable / At Risk”,
  week-over-week movement, domain cards, missing-data flags (`pages/report-builder.md`,
  `pages/features.md`).
- **AI summaries:** review Site Explorer, GSC, GA4, Facebook Ads and Rank Tracker data to
  draft an account update (`pages/report-builder.md`).
- “Pulls 40+ data sources”; reports refresh daily (`pages/features.md`).
- Weekly cadence appears in Atlas Agent example (“weekly Monday report”) and report cadence
  (`pages/atlas-agent.md`, `pages/report-builder.md`).
- UI/routes: `/report-builder/*`, `full-report`, `full-report-v2`, `-pdf`, public variants;
  labels “Report Builder”, “Report Builder (AI Storytelling)”, “Reports” (`ui-map.md`
  §2.3–2.4).

### 6.2 Our existing coverage (exact paths)

| Area                  | Repo path                                                                                                                                                                                                                                                                                                                                                                                                 | Notes                                                                                                         |
| --------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------- |
| Weekly report feature | `src/server/features/weekly-report/weeklyReportContent.ts` (`WeeklyReportEventProperties`: projectName, siteName, dateRange, clicks/impressions/ctr/position deltas, rank tracking summary, siteAuditIssues/siteAuditDetail, reportUrl, query/page movers), `sendWeeklyReports.ts` (`WEEKLY_REPORT_BATCH_SIZE = 40`), `WeeklyReportRepository.ts`, `weeklyReportWindow.ts` (`getWeeklyReportWeek`), tests | Existing weekly GSC + rank-tracking + audit-issues email summary; **no visibility trend or top-fixes fields** |
| Workflow/email        | `src/server/workflows/WeeklyReportWorkflow.ts`, `src/server/email/loops.ts`                                                                                                                                                                                                                                                                                                                               | Loops `weekly_report_ready` event properties are primitives-only (arrays flattened to numbered slots)         |
| Data sources used     | `src/server/features/gsc/services/GscService.ts`, `gsc/searchPerformanceReport.ts`; `rank-tracking/repositories/RankTrackingRepository.ts`, `rank-tracking/services/rankTrackingResults.ts`; `audit/repositories/AuditRepository.ts`, `auditSummaryQueries.ts` (`getIssueTypePageCountsForAudit`)                                                                                                         | Pattern for adding visibility trend + top fixes                                                               |
| Reports               | `src/routes/_app/p/$projectId/reports/*`, `src/server/features/reports/*`, MCP `report-tools.ts`                                                                                                                                                                                                                                                                                                          | Core report list/detail/templates + share exist                                                               |
| LLM summaries         | `src/server/lib/openrouter.ts` (env-gated)                                                                                                                                                                                                                                                                                                                                                                | AI Storytelling not implemented; if added, gate on OPENROUTER key                                             |

### 6.3 Gaps to build

| Gap                                                                      | Plan task                                                                                                                                                                                                          | Acceptance criteria                                                                                                                                                                                                                                    |
| ------------------------------------------------------------------------ | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| Weekly report visibility trend section                                   | **P6.2** — modify `src/server/features/weekly-report/weeklyReportContent.ts`, `sendWeeklyReports.ts`, `WeeklyReportRepository.ts` (+ tests) using `features/ai-visibility/services/aiVisibilityTrend.ts` / results | New event/email fields for AI visibility trend (score / mention trend over report week) populated from stored visibility runs; missing visibility data renders a clear “not connected/not tracked” state (no crash); tests cover present + absent data |
| Weekly report top-fixes section                                          | **P6.2** — same files, using P3.1/P3.2 fix recommendations                                                                                                                                                         | Email/report includes top fixes (prioritized, with page count/impact summary); empty state clean; tests green; `pnpm test` no regression                                                                                                               |
| AI Storytelling / Portfolio Summary / 40+ source matrix / full-report-v2 | —                                                                                                                                                                                                                  | **Backlog / out of v1**; weekly report sections above are the v1 scope. Do not promise Portfolio Summary in UI.                                                                                                                                        |

### 6.4 LiteScrape / Scrappa endpoints serving this module

- **None directly** — weekly report reads internal stored GSC/rank/audit/visibility data.
  LiteScrape is involved only indirectly through the visibility collection run that feeds the
  trend section (§1.4).

---

## 7. Cross-cutting: MCP surface and comparison summary

From `mcp-notes.md` (32-row comparison table, public docs only):

- **Their server:** base `https://mcp.searchatlas.com`; endpoints `/mcp/` (full catalog,
  Claude + other clients, `X-API-KEY` / OAuth 2.1, Streamable HTTP+SSE, trailing slash
  required), `/api/v1/mcp` (ChatGPT), `/mcp/{namespace}/` (21 scopes, JWT bearer per docs),
  `/mcp/lite/` (subset for large-catalog clients), `/api/v1/mcp/community` (no auth, strict
  limits, not for production). Rate limit 40 req/min/API key → HTTP 429 with `retry-after`.
  Reading data costs zero credits; writes require confirmation; plan-gated (`mcp-notes.md`
  §1.1–1.4).
- **Only documented tool names:** `otto_find_project_by_hostname` (args `{"hostname":"example.com"}`),
  `cs_create`, `cs_build` (`mcp-notes.md` §1.3). Catalog size is “over 220” then “roughly
  500 tools / ~1.9 MB `tools/list`” — treat as growing, not a spec.
- **Our server already matches transport/auth:** `src/server/mcp/context.ts` (`MCP_ROUTE =
  "/mcp"`), `transport.ts` (`createMcpHandler`), `oauth-provider.ts` + `api-key-auth.ts`,
  `catalog.ts` registers 106 entries (102 tools + 4 legacy aliases) across 57 non-test tool
  modules (89 `.ts` files incl. tests; 104 unique tool names in non-test tool files).
  We do **not** have per-product namespace endpoints, `/mcp/lite/`, an unauthenticated
  community endpoint, or per-key rate-limit headers — all **backlog** (not required by plan;
  their own docs show ~500 tools breaks ChatGPT).
- **Genuinely differentiating gaps mapped to phases:**
  - Phase 2: extra engines + canonical brand/citation scoring + citation win-back
    (`/mcp/llm-visibility/` parity; 14 existing visibility tools).
  - Phase 3: ranked fix packs + `audit_top_fixes` (`/mcp/otto/` parity; existing
    `site-audit-tools.ts` has 5 audit tools).
  - Phase 4: content brief + coverage + `content_brief` (`/mcp/content-genius/` parity; no
    content feature today).
  - Phase 5: Atlas Agent action-plan + approve flow (their `/mcp/orchestrator/`; agent is not
    an MCP tool today).
  - Phase 6: white-label report branding + weekly report sections (`/mcp/rb/` parity;
    report CRUD/templates/sharing exist).
- **Rows with no phase (backlog):** OTTO-project GSC link tools, sentiment, SoV API tool,
  keyword gap, multi-domain backlink gap, brand signals, structured Brand Vault,
  GSC site events, indexer/sitemap, heatmap snapshots, knowledge graph, platform
  namespaces/lite/community/rate-limit headers.
- **New tool names defined by this clone** (ours, not theirs): `audit_top_fixes` (§2.3),
  `content_brief` (§3.3); existing `ai-visibility-tools.ts` tool names remain authoritative
  for visibility; `explore_prompt` remains.

---

## 8. Deliberately out of v1

Reasons from `mcp-notes.md` §3 and plan risk #7 (OAuth app credentials, data volume, YAGNI,
passive-RE legal boundary):

1. **Smart Ads / OTTO PPC / Meta Ad Studio** (`/mcp/otto-ppc/`, `/mcp/social-hub/` ads-adjacent,
   Google Ads campaign creation, budgets, RSA copy, negative keywords). Needs Google Ads /
   Meta app credentials and ad-account data we do not have.
2. **GBP Galactic automation** (`/mcp/local-seo-gbp/` writes: AI review replies,
   publish/unpublish, post automation; `/mcp/local-seo-citations/` NAP submission to
   aggregator networks; heatmap snapshots beyond existing read). Needs Google Business
   Profile OAuth + paid citation networks. We keep **read-only** GBP tools in
   `src/server/mcp/tools/local-seo-tools.ts`.
3. **Website Studio** (`/mcp/website-studio/`: AI site/landing-page builder, multi-page
   projects, custom domains/SSL, CDN publishing, lead forms, webhooks). Hosting/CDN/domain
   infrastructure and YAGNI.
4. **Social Hub** (`/mcp/social-hub/`: scheduling, AI captions/images, publishing). No
   social account OAuth in v1.
5. **Cloud Stack / Signal Genesys / Press Releases / Digital PR**
   (`/mcp/cloud-stack/`, `/mcp/press-release/`, `/mcp/digital-pr/`: paid cloud-provider
   backlink content, press release distribution, outreach campaigns with linked inboxes).
   Paid placement networks + inbox OAuth; only documented Cloud Stack tools are `cs_create` /
   `cs_build`.
6. **LinkLab publisher marketplace** (`/mcp/linklab/`: browse publishers, buy/manage guest
   post placements). We read backlink data via `backlink-provider.ts`; we do not run a
   marketplace.
7. **Authority Building scope** (`/mcp/authority-building/`) as a separate surface beyond
   the above.
8. **OTTO install / diagnostics / schema deploy / pixel / CMS push** (Indexer, OTTO Schema,
   Install & Diagnostics, Universal CMS connectors, WordPress plugin heartbeats). Our audit
   is crawl-and-report; fixes ship as a fix pack for a human (Phase 3).
9. **Their 220–500-tool breadth itself**: ~21 namespaces, unauthenticated community endpoint,
   `/mcp/lite/` discovery layer, per-product namespace auth (JWT bearer). We keep one `/mcp`
   endpoint + OAuth/API key and grow only through the phases.
10. **AI visibility sentiment analysis** (table row 5): not in our plan — flagged backlog, not
    silently promised.
11. **LLM Visibility UI tabs not scheduled**: Sentiment, Fact Check, Agent Analytics (and full
    Prompt Simulator), Answer Engine Insights / Prompt Volumes, QUEST; **Content Genius**
    SCHOLAR 12-dimension grader, 15+ microagents, Topical Maps, CMS publishing; **Report
    Builder** AI Storytelling, Portfolio Summary, 40+ sources; **white-label client portals /
    branded dashboards / host swapping**; **Universal Credits billing UI / HDC**.
12. **GSC 15+ report pages, Site Explorer ad/competitor pages, keyword gap, brand radar,
    3D crawl visualization, email alerts** — observed in their routes but outside the six
    clone modules; backlog.

---

## 9. Traceability and verification checklist

Sources consolidated: `docs/searchatlas/feature-map.md` (425 lines),
`docs/searchatlas/ui-map.md` (310 lines), `docs/searchatlas/mcp-notes.md` (307 lines),
`docs/searchatlas/pages/*.md` (23 files), and reverse-skill evidence
`/root/reverse-skill/work/searchatlas-clone/evidence/E-01-chunks.md`.

Phase 2–6 acceptance gate (unchanged from plan):

```bash
cd /root/open-seo-analysis
pnpm test                 # no regression vs P1.2 baseline
pnpm types:check          # exit 0
pnpm check                # exit 0
pnpm test:e2e -- tests/searchatlas-agent-plan.spec.ts
```

Per-task: failing test → minimal implementation → pass → targeted `pnpm vitest run <file>`
→ record exact test counts; no subagent commits (orchestrator commits).

| Module             | Tasks     | Primary new files                                                                                                                                     | Primary modified files                                                                                                                      |
| ------------------ | --------- | ----------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------- |
| (a) LLM Visibility | P2.1–P2.3 | `features/ai-visibility/services/brandScoring.ts` (+test), `lib/scrappa/llmAnswers.ts` (+test), `features/ai-visibility/providers/scrappa.ts` (+test) | `lib/provider-access.ts`, `.env.example`, `routes/_app/p/$projectId/ai-visibility/index.tsx`, optionally `mcp/tools/ai-visibility-tools.ts` |
| (b) OTTO fix packs | P3.1–P3.4 | `features/audit/fixRecommendations.ts` (+test), `features/audit/services/fixPacks.ts` (+test)                                                         | `mcp/tools/site-audit-tools.ts`, `mcp/catalog.ts`, audit route/UI                                                                           |
| (c) Content Genius | P4.1–P4.3 | `features/content/{briefs,coverage,articles}.ts` (+tests), `mcp/tools/content-brief-tools.ts`                                                         | `mcp/catalog.ts`, project UI route                                                                                                          |
| (d) Atlas Agent    | P5.1–P5.3 | `tests/searchatlas-agent-plan.spec.ts`                                                                                                                | `features/agent/{instructions,tools,runAgent}.ts`, `routes/_app/agent.tsx`                                                                  |
| (e) White-label    | P6.1      | branding settings module                                                                                                                              | `features/reports/{sharePage,reportSocialImage}.tsx`, settings routes                                                                       |
| (f) Weekly reports | P6.2      | —                                                                                                                                                     | `features/weekly-report/{weeklyReportContent,sendWeeklyReports,WeeklyReportRepository}.ts` (+tests)                                         |
