# SearchAtlas MCP — notes from public docs (Task P0.4)

Passive research only (public GETs, no auth attempts, no `tools/list` call). Everything below is
quoted or paraphrased from pages fetched on **2026-12-30**. Where the public docs do not state
something, it is marked as not stated rather than inferred.

## Primary sources

| Source                                          | URL                                                                                                                           | Used for                                                                           |
| ----------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------- |
| Marketing page                                  | `https://searchatlas.com/mcp/` (411,751 bytes; cached copy `/root/.hermes/cache/scratch/sa-probe/mcp.html`)                   | Positioning, client flows, setup prompt, "what you can ask"                        |
| Public page chunk                               | `https://searchatlas.com/_next/static/chunks/5592-9fa0ebb7cec1d79b.js`                                                        | The literal "Copy setup prompt" text and the endpoint it names                     |
| Help: How to Connect MCP (Overview)             | `https://help.searchatlas.com/hc/searchatlas-help/articles/1786754954-how-to-connect-mcp-overview`                            | Endpoints, auth model, failure causes                                              |
| Help: Search Atlas MCP Server (space entry)     | `https://help.searchatlas.com/hc/searchatlas-help/articles/search-atlas-mcp-server-14708289`                                  | Service list, client setup snippets, rate limit, community endpoint, curl examples |
| Help: FAQ — API & MCP Server                    | `.../articles/1786755597-frequently-asked-questions-api-mcp-server`                                                           | Tool count ("over 220"), namespace list, JWT bearer, streamable-HTTP note          |
| Help: Connecting Search Atlas MCP to ChatGPT    | `.../articles/1786755414-connecting-search-atlas-mcp-to-chat_gpt`                                                             | ChatGPT URL, OAuth 2.1, plan requirements                                          |
| Help: ChatGPT MCP shows zero tools              | `.../articles/1794416607-chat_gpt-mcp-shows-zero-tools`                                                                       | Catalog size (~500 tools, ~1.9 MB), `/mcp/lite/` workaround                        |
| Help: Connect MCP in Claude (Desktop & Browser) | `.../articles/1786755454-connect-mcp-in-claude-desktop-browser`                                                               | Claude connector steps, white-label login caveat                                   |
| Help: Install the Search Atlas MCP Server       | `.../articles/1789447412-install-the-search-atlas-mcp-server`                                                                 | Claude CLI + Codex config snippets                                                 |
| Help: MCP for AI Visibility                     | `.../articles/1786755345-mcp-for-ai-visibility`                                                                               | AI Visibility capability list                                                      |
| Help: MCP for Report Builder                    | `.../articles/1786754952-mcp-for-report-builder`                                                                              | Report Builder capability list                                                     |
| Help: MCP for Cloud Stack                       | `.../articles/1786755400-mcp-for-cloud-stack`                                                                                 | `cs_create` / `cs_build` tool names                                                |
| Help: Troubleshooting MCP connection issues     | `.../articles/1786755437-troubleshooting-mcp-connection-issues`                                                               | "otto_urls not found" error note                                                   |
| Official API/MCP reference (Redoc)              | `https://docs.searchatlas.com/` (reachable from Help: MCP API Documentation, `.../articles/1786754950-mcp-api-documentation`) | MCP tag, 21 scope endpoints, JSON-RPC schema, per-scope summaries and tool counts  |

---

## 1. Their MCP

### 1.1 Endpoint URLs

Base URL: `https://mcp.searchatlas.com` (OpenAPI tag `MCP Server: Overview`: "Base URL:
`https://mcp.searchatlas.com`", "Auth: `X-API-KEY` header").

| Endpoint                                           | Audience                                            | Source quote                                                                                                                                   |
| -------------------------------------------------- | --------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------- |
| `https://mcp.searchatlas.com/mcp/`                 | Claude and other MCP clients; full catalog          | "Claude (and other MCP clients): https://mcp.searchatlas.com/mcp/"                                                                             |
| `https://mcp.searchatlas.com/api/v1/mcp`           | ChatGPT                                             | "ChatGPT: https://mcp.searchatlas.com/api/v1/mcp"                                                                                              |
| `https://mcp.searchatlas.com/mcp/{namespace}/`     | Per-product scoped catalogs                         | "The server also exposes per-product namespaces, for example /mcp/otto/ and /mcp/local-seo-gbp/ … the root endpoint aggregates all namespaces" |
| `https://mcp.searchatlas.com/mcp/lite/`            | Clients that cannot load the full catalog (ChatGPT) | "Lite keeps a short list of common tools visible and can search, describe, and run the rest by name."                                          |
| `https://mcp.searchatlas.com/api/v1/mcp/community` | Community/testing, no auth                          | "No authentication required / Strict rate limits / Limited tools / Not recommended for production"                                             |

Protocol details:

- JSON-RPC 2.0 over "MCP over Streamable HTTP with SSE"; **trailing slash required**: "A trailing
  slash on the URL is required: https://mcp.searchatlas.com/mcp/ not …/mcp." (FAQ)
- Methods: `tools/list`, `tools/call` (`{jsonrpc:"2.0", id, method, params:{name, arguments}}`).
- The 21 `/mcp/{scope}/` POST endpoints are documented at `https://docs.searchatlas.com/` with
  `servers: [{"url": "https://mcp.searchatlas.com"}]`.

### 1.2 Auth + connectivity flow

Their own summary (Overview article):

> "There is a single Search Atlas MCP server and a single authentication model. ChatGPT uses its
> own URL for that same server. Everything else — which client, which plan, or which namespace —
> is a variation on these two basics."

> "The MCP server validates credentials issued by the main Search Atlas platform. It does not
> issue its own credentials. OAuth is the recommended and supported path for all customer-facing
> scenarios. The server also accepts a Search Atlas API key via the X-API-Key header, but that
> path exists for scripts and server-to-server integrations where an interactive browser login is
> not possible. It is not recommended for regular customer use."

- **OAuth 2.1** (ChatGPT article): "SearchAtlas MCP v2 … authenticates using the OAuth 2.1
  standard. OAuth 2.1 support is fully live for both the Claude and ChatGPT listings."
  Client holds and refreshes the credential automatically after the one-time browser sign-in
  (Overview).
- **API key** (`X-API-KEY` / `x-api-key`) for public `/mcp/` and scripts; **JWT Bearer**
  (`Authorization: Bearer …`) is what the FAQ names for **namespace-scoped** endpoints
  ("API Key (x-api-key header) — for the public /mcp/ endpoint (all tools). JWT Bearer Token
  (Authorization: Bearer ***) — for namespace-scoped endpoints. Requires an active subscriber
  account."). Docs and articles disagree slightly on whether namespaces take an API key or a
  JWT — both are stated publicly.
- Keys live at **Avatar Menu → Settings → API Keys** (FAQ); some articles say "Settings → API
  Key". REST API docs: `https://developers.searchatlas.com` (FAQ) / `https://docs.searchatlas.com/`.
- **Plan-gated:** "MCP access is controlled at the plan level"; "A Search Atlas account: the free
  7-day trial or any paid plan." (marketing page).

Client flows:

| Client               | How they say to connect               | Quote / snippet                                                                                                                                                                                                                                                                      |
| -------------------- | ------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| ChatGPT              | `/api/v1/mcp`, choose OAuth           | "In Search Atlas, use the ChatGPT MCP server URL https://mcp.searchatlas.com/api/v1/mcp … Choose OAuth … Do not use the Claude URL (https://mcp.searchatlas.com/mcp/)." Requires a plan with Developer Mode/custom connectors (Free: not supported; Pro/Team/Enterprise/Edu likely). |
| Claude (web/Desktop) | Custom connector                      | "Customize → Connectors → Add connector → Add custom connector … Name the connector Search Atlas … Paste https://mcp.searchatlas.com/mcp/ … Click Connect … Click Authorize."                                                                                                        |
| Claude Code (CLI)    | one command                           | `claude mcp add --transport http searchatlas https://mcp.searchatlas.com/mcp/ --header "X-API-KEY: ***"`                                                                                                                                                                             |
| Cursor               | one line in settings                  | `{"mcpServers":{"searchatlas":{"url":"https://mcp.searchatlas.com/mcp/","headers":{"X-API-KEY":"…"}}}}` (Cursor Settings → MCP & Integrations)                                                                                                                                       |
| Codex                | one config block                      | `~/.codex/config.toml`: `[mcp_servers.searchatlas]` + `url = "https://mcp.searchatlas.com/mcp/"` + `http_headers = { "X-API-KEY" = "…" }`                                                                                                                                            |
| VS Code / Warp       | `.vscode/mcp.json` / `npx mcp-remote` | documented in the "Search Atlas MCP Server" space article                                                                                                                                                                                                                            |
| Borg                 | already wired                         | Marketing page: "Search Atlas inside Use Borg. It's already connected. No prompt, no setup." ("Borg is the AI workspace for teams from the makers of Search Atlas.")                                                                                                                 |

Marketing page framing: "Connect Search Atlas to Claude, ChatGPT, Cursor or Codex once. Then ask in
plain words, and your AI does the SEO work in your account." · FAQ: "No. In Claude or ChatGPT you
paste one link and sign in with your Search Atlas account. Cursor and Codex need one line in a
settings file." · FAQ: "Reading your data uses zero credits. Anything that changes your site asks
for your confirmation first." · FAQ: "Your AI signs in to your own Search Atlas account with OAuth,
the same secure sign-in you use every day." · "It does the work, not just advice: Your AI can run
audits, queue OTTO fixes, write content briefs and build reports right in your account."

The literal **setup prompt** offered by the "Copy setup prompt" button (from the public page
chunk, not visible in the rendered HTML text):

> "Help me connect to Search Atlas. If I need to create an account, send me to
> https://dashboard.searchatlas.com/register/ and wait for me to finish.
>
> Add the Search Atlas MCP server at https://mcp.searchatlas.com/mcp/ if you can, or walk me
> through adding it in settings. When Search Atlas asks me to sign in and approve access, let me
> do that in my browser and wait for me to confirm.
>
> Then verify the connection by asking Search Atlas for its list of available tools. Tell me if it
> worked or what I need to do next."

### 1.3 Tool names and catalog size — what is actually public

**Important:** SearchAtlas does **not** publish a full tool-name list on its marketing page or in
the help center. Their docs say the authoritative list is the live `tools/list` (requires an
account) and the Dashboard's Settings → API Keys page ("AMM Toolkit documentation may reference
older, deprecated MCP tool names — always use the tool list in the current Avatar Menu → Settings
→ API Keys page as the authoritative reference." — FAQ). We did not call `tools/list` (passive
rule). What is publicly stated:

- Size: "It exposes **over 220 tools** organized by product — OTTO, GBP, PPC, Social Hub, Content
  Genius, Press Releases, AI Visibility (formerly LLM Visibility), heatmaps, Site Explorer, and
  more." (FAQ, checked 2026-12-30). Later article: "The full Search Atlas MCP server advertises
  **roughly 500 tools**, and that `tools/list` response is about **1.9 MB**." (ChatGPT zero-tools
  article). Treat the number as growing; ~220 → ~500 within the docs.
- The docs tag says it "Supports **21 scopes** covering all SearchAtlas products."
- The **only fully documented tool-call example** in the help center is:
  `otto_find_project_by_hostname` with `arguments: {"hostname":"example.com"}` (curl example in
  the "Search Atlas MCP Server" article).
- Cloud Stack article references two tool names: `cs_create` and `cs_build` ("The separate
  `cs_create` and `cs_build` MCP tools may be merged into a single `cs_create` action.").
- Troubleshooting article quotes an error string `otto_urls not found` on domain-level schema
  deploy (error text, not confirmed as a tool name).

Per-scope tool counts / summary lines from `https://docs.searchatlas.com/` (OpenAPI tag
`MCP Server: MCP Tools`, fetched 2026-12-30):

| Scope endpoint                   | Public summary (verbatim where quoted)                                                                                                                                                                           |
| -------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `POST /mcp/`                     | "Access all available MCP tools across all scopes."                                                                                                                                                              |
| `POST /mcp/authority-building/`  | "MCP tools for authority building. Shared common tools (Brand Vault, Knowledge Graph, payments) are available in this scope."                                                                                    |
| `POST /mcp/cloud-stack/`         | "11 tools for cloud stack management: create, build, publish, list, update, delete cloud stacks and templates on enterprise cloud providers."                                                                    |
| `POST /mcp/content-genius/`      | "40+ tools for AI content creation: article CRUD, AI generation pipeline, DKN management, topical maps, CMS publishing (WordPress and external), semantic grading, Brand Vault management, and project folders." |
| `POST /mcp/digital-pr/`          | "9 tools for digital PR outreach: campaign management, email templates, sending settings, project listing, and linked email accounts."                                                                           |
| `POST /mcp/gsc/`                 | "Tools for Google Search Console: performance data retrieval and site event management."                                                                                                                         |
| `POST /mcp/indexer/`             | "Tools for URL indexing and sitemap management via OTTO projects."                                                                                                                                               |
| `POST /mcp/keywords/`            | "Tools for keyword research: rank tracking projects, keyword analytics, competitor analysis, SERP data, and ranking reports. Includes keyword gap analysis and tracked keyword management."                      |
| `POST /mcp/linklab/`             | "Tools for the LinkLab publisher marketplace: browse publishers and manage guest post placements."                                                                                                               |
| `POST /mcp/llm-visibility/`      | "Tools for tracking brand visibility and sentiment across AI platforms (ChatGPT, Gemini, Perplexity, etc.)."                                                                                                     |
| `POST /mcp/local-seo-citations/` | "Tools for NAP citation scanning, results checking, and aggregator network submission."                                                                                                                          |
| `POST /mcp/local-seo-gbp/`       | "9 tools for Google Business Profile reviews: list reviews, AI-generate replies, publish/unpublish replies, review stats, and automation settings."                                                              |
| `POST /mcp/local-seo-heatmaps/`  | "Tools for local SEO heatmap tracking: business setup, grid configuration, keyword tracking, snapshots, and analytics."                                                                                          |
| `POST /mcp/orchestrator/`        | "Orchestrator tool - routes requests to the appropriate scoped tool endpoint automatically."                                                                                                                     |
| `POST /mcp/otto/`                | "3 tools for OTTO GSC integration: check, connect, and disconnect GSC property links on OTTO projects."                                                                                                          |
| `POST /mcp/otto-ppc/`            | "Tools for Google Ads campaign management via OTTO PPC: campaign creation, keyword targeting, ad management, and performance analytics."                                                                         |
| `POST /mcp/press-release/`       | "Tools for press release creation and distribution via Signal Genesys network."                                                                                                                                  |
| `POST /mcp/rb/`                  | "Tools for Report Builder: custom report creation, management, and email configuration."                                                                                                                         |
| `POST /mcp/site-explorer/`       | "7+ tools for competitor and domain research: Site Explorer projects, keyword research projects, keyword gap analysis, backlink data, brand signals, and holistic audits."                                       |
| `POST /mcp/social-hub/`          | "Tools for social media post scheduling, AI content generation, and publishing."                                                                                                                                 |
| `POST /mcp/website-studio/`      | "Tools for AI website creation, landing page management, and publishing."                                                                                                                                        |

The FAQ's shorter namespace list (10 names, no leading/trailing slash notation):
`otto`, `gbp`, `ppc`, `social-hub`, `content-genius`, `press-release`, `llm-visibility`,
`local-seo-heatmaps`, `site-explorer`, `cloud-stack`.

AI Visibility capability list (Help: MCP for AI Visibility): "track how your brand appears in
AI-generated answers", "manage visibility projects", "review queries and tracked topics", "compare
your visibility against competitors", "review citations and sources referenced by AI systems",
"monitor visibility trends over time", "analyze share of voice", "review sentiment and prompt-level
analysis"; platforms named ChatGPT, Claude, Perplexity, Gemini, "other LLM-powered search surfaces".
Report Builder: "create reports, manage templates, and retrieve report outputs" across product
areas.

### 1.4 Limits and operational notes (as documented)

- **Rate limit:** "40 requests per minute per API key" → HTTP 429 with `retry-after` (one article
  says per API key, FAQ says per user).
- Errors: 401 (bad/missing key), 403 (permissions), 429 (rate limit), `-32601` method not found,
  `-32602` invalid params.
- No extra cost for MCP itself: "No additional cost for MCP itself / Usage is tied to your Search
  Atlas plan"; marketing page: "Reading your data uses zero credits. Anything that changes your
  site asks for your confirmation first."
- "Some tools require explicit user confirmation before executing destructive or financial
  actions (e.g., bulk deletions, credit purchases)."
- "Not all tools are available in every namespace endpoint — use the full /mcp/ endpoint if a tool
  is missing from a namespace-specific one."
- ChatGPT caveat: full catalog (~500 tools / ~1.9 MB `tools/list`) makes ChatGPT list 0 tools;
  use `/mcp/lite/` or one product endpoint. "Each product connection is separate."
- White-label agencies: OAuth opens `dashboard.searchatlas.com`; a white-label login does not work
  there (Claude article explains replacing only the host with the agency domain).
- Named failure causes (Overview): not already logged into Search Atlas; plan does not include MCP
  access; stale/expired session.

### 1.5 How our server compares on connectivity (context for the table)

Our MCP is already the same shape: a single `/mcp` route (`MCP_ROUTE = "/mcp"`,
`src/server/mcp/context.ts`), Streamable HTTP via `createMcpHandler`
(`src/server/mcp/transport.ts`), OAuth (Cloudflare `workers-oauth-provider`,
`src/server/mcp/oauth-provider.ts`, with `/.well-known/oauth-protected-resource` discovery) **and**
`x-api-key` auth (`src/server/mcp/api-key-auth.ts`). README: "MCP clients (Claude, ChatGPT, Codex,
Cursor) sign in with the same accounts." We do not have: per-product namespace endpoints, a
`/mcp/lite/` discovery subset, an unauthenticated community endpoint, or a `tools/list` split.
Gap is tool coverage and an agent-orchestrator entry point, not transport/auth. Tool catalog size:
`src/server/mcp/catalog.ts` registers 106 entries (102 tools + 4 legacy aliases) across 57
non-test tool modules (89 `.ts` files including tests); 104 unique tool `name:` strings appear in
non-test tool files (widget tools are separate).

---

## 2. Comparison table — SearchAtlas MCP → our MCP

Phase legend (from the implementation plan, `Task P0.4` context):
**Phase 2** = LLM Visibility extensions (P2.1 brand/citation scoring, P2.2 Scrappa llm-answers
provider, P2.3 engine matrix + citation win-back UI) · **Phase 3** = OTTO-lite fix packs and
`audit_top_fixes` (P3.1–P3.4) · **Phase 4** = Content Genius-lite: content brief, coverage score,
article generation + `content_brief` tool (P4.1–P4.3) · **Phase 5** = Atlas Agent action-plan
persona/tools and approve flow (P5.1–P5.2) · **Phase 6** = white-label + weekly report sections.
"backlog" = no phase in the current plan. "out of scope v1" = explicitly excluded (see §3).

| #   | SearchAtlas scope / capability (public docs)                                                                                                                                                                                                                                                                                            | Our equivalent (`src/server/mcp/tools/` file — tool names)                                                                                                                                                                                                                                                                                                                             | Gap                                                                                                                                                               | Plan phase                                                                    |
| --- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------- |
| 1   | `/mcp/otto/` — "Full SEO automation, audits, fixes, indexing, link building" (service table); marketing asks: "Fix the technical SEO issues on my site", "Which pages are missing schema?"                                                                                                                                              | `site-audit-tools.ts` — `run_site_audit`, `get_audit_status`, `get_audit_issues` (each issue carries `how_to_fix`), `get_audit_pages`, `get_audit_lighthouse`; `site-audit-cleanup-tools.ts` — `list_site_audits`, `delete_site_audit`                                                                                                                                                 | No OTTO-style ranked fix-pack generator, no `audit_top_fixes` tool, no schema markup management/fix application                                                   | Phase 3 (P3.1–P3.3); schema fix-apply → backlog                               |
| 2   | `/mcp/otto/` — "3 tools for OTTO GSC integration: check, connect, and disconnect GSC property links on OTTO projects"                                                                                                                                                                                                                   | `google-connection-tools.ts` — `list_search_console_sites`, `set_search_console_site`; `search-console-tools.ts` — `get_search_console_performance`, `inspect_urls`                                                                                                                                                                                                                    | No OTTO-project-scoped GSC link check/connect/disconnect tool; per-project binding exists (`set_search_console_site`) but not under an OTTO project model         | backlog (not needed for v1 clone)                                             |
| 3   | `/mcp/llm-visibility/` — "tracking brand visibility and sentiment across AI platforms (ChatGPT, Gemini, Perplexity, etc.)"; platforms in the AI Visibility article: ChatGPT, Claude, Perplexity, Gemini + "other LLM-powered search surfaces"                                                                                           | `ai-visibility-tools.ts` — `get_ai_visibility_tracker`, `save_ai_visibility_tracker`, `run_ai_visibility_check`, `get_ai_visibility_run`, `get_ai_visibility_results`, `get_ai_visibility_answer`, `export_ai_visibility_data`; 6 engines today (`src/shared/ai-visibility.ts`: chatgpt, gemini, google_ai_overview, google_ai_mode, claude, perplexity)                               | Missing engines vs their 9-platform plan fact (ChatGPT, Gemini, Google AI Mode, Copilot, Perplexity, Claude, Muse, DeepSeek, Grok): Copilot, Muse, DeepSeek, Grok | Phase 2 (P2.2)                                                                |
| 4   | `/mcp/llm-visibility/` — citations & sources ("review citations and sources referenced by AI systems"); marketing menu: "LLM Visibility — Track and grow AI search citations"                                                                                                                                                           | `ai-visibility-tools.ts` — `get_ai_visibility_sources`, `get_ai_visibility_answer`; `src/server/features/ai-visibility/services/aiVisibilityMatching.ts`                                                                                                                                                                                                                               | No canonical brand-mention/citation scoring module and no citation win-back (lost-citation) view                                                                  | Phase 2 (P2.1, P2.3)                                                          |
| 5   | `/mcp/llm-visibility/` — "review sentiment" / "sentiment trends" (AI Visibility article; competitor benchmarking scope description)                                                                                                                                                                                                     | none — no sentiment code in `src/server/features/ai-visibility` or `src/server/mcp/tools/ai-visibility-tools.ts`                                                                                                                                                                                                                                                                       | Sentiment scoring/trend across engines is absent                                                                                                                  | backlog (not in current plan)                                                 |
| 6   | `/mcp/llm-visibility/` — "compare your visibility against competitors", "analyze share of voice"                                                                                                                                                                                                                                        | `ai-visibility-tools.ts` — `get_ai_visibility_results` (brand comparison counts), `get_ai_visibility_trend` (period comparison), `get_ai_visibility_tracker` (competitor list)                                                                                                                                                                                                         | No explicit share-of-voice metric/benchmark output or competitor comparison view                                                                                  | Phase 2 (P2.3 UI; scoring pieces in P2.1) — no dedicated SoV API tool in plan |
| 7   | `/mcp/llm-visibility/` — "review prompt-level analysis" / prompt simulation                                                                                                                                                                                                                                                             | `explore-prompt.ts` — `explore_prompt` (one prompt in ChatGPT or compare ChatGPT/Claude/Gemini/Perplexity); `ai-visibility-tools.ts` — `generate_ai_visibility_prompts`, `research_ai_visibility_prompts`                                                                                                                                                                              | Prompt-level data exists; no engine × prompt matrix screen                                                                                                        | Phase 2 (P2.3)                                                                |
| 8   | `/mcp/keywords/` — "rank tracking projects" / "Rank tracking, SERP analysis, competitor tracking"                                                                                                                                                                                                                                       | `create-rank-tracker.ts` (`create_rank_tracker`), `get-rank-tracker.ts` (`get_rank_tracker`), `run-rank-tracker.ts` (`run_rank_tracker`), `get-rank-history.ts` (`get_rank_history`), `add-rank-tracking-keywords.ts`, `remove-rank-tracking-keywords.ts`, `pin-rank-tracking-keywords.ts`, `set-rank-tracker-schedule.ts`, `estimate-rank-tracker-cost.ts`, `archive-rank-tracker.ts` | None material                                                                                                                                                     | — (covered)                                                                   |
| 9   | `/mcp/keywords/` — "keyword research … keyword analytics"                                                                                                                                                                                                                                                                               | `research-keywords.ts` (`research_keywords`), `dataforseo-research-tools.ts` (`get_keyword_metrics`), `get-suggested-keywords.ts`, `save-keywords.ts`, `list-saved-keywords.ts`, `remove-saved-keywords.ts`, `get-domain-keyword-suggestions.ts`                                                                                                                                       | None material                                                                                                                                                     | — (covered)                                                                   |
| 10  | `/mcp/keywords/` — "SERP data"                                                                                                                                                                                                                                                                                                          | `get-serp-results.ts` (`get_serp_results`), `search-serp-locations.ts`, `search-google-jobs.ts`                                                                                                                                                                                                                                                                                        | None material                                                                                                                                                     | — (covered)                                                                   |
| 11  | `/mcp/keywords/` — "competitor analysis … includes keyword gap analysis"                                                                                                                                                                                                                                                                | `dataforseo-research-tools.ts` (`find_serp_competitors`, `get_ranked_keywords`), `get-domain-overview.ts`, `get-domain-keyword-suggestions.ts`                                                                                                                                                                                                                                         | No explicit A-vs-B keyword-gap tool (only single-domain keyword lists / SERP competitors)                                                                         | backlog                                                                       |
| 12  | `/mcp/site-explorer/` — "backlink data", backlink profile / refdomains / backlink gap (Backlink Analysis tag)                                                                                                                                                                                                                           | `get-backlinks-overview.ts`, `get-backlinks-profile.ts`, `backlink-provider.ts` (shared input/output), `moz-backlink-overview.ts`, `moz-backlink-profile.ts`                                                                                                                                                                                                                           | No multi-domain backlink gap / profile comparison tool                                                                                                            | backlog                                                                       |
| 13  | `/mcp/site-explorer/` — "brand signals" (Brand Signals: "Analyze and submit brand signal scores for LLM visibility and citation tracking")                                                                                                                                                                                              | `company-research-tools.ts` (`get_brand_profile`), `web-insights-tools.ts` (`get_website_styleguide`, `research_web`) — adjacent only                                                                                                                                                                                                                                                  | No brand-signal scoring or submission                                                                                                                             | backlog                                                                       |
| 14  | `/mcp/content-genius/` — "40+ tools … article CRUD, AI generation pipeline, DKN management, topical maps, CMS publishing (WordPress and external), semantic grading, Brand Vault management, and project folders"; marketing: "write content briefs", "Write a brief for 'best hiking tents'", "Which article should we refresh first?" | none — no `src/server/features/content` directory and no content tool module today                                                                                                                                                                                                                                                                                                     | No content brief generator, no coverage/semantic score, no article generation, no `content_brief` MCP tool                                                        | Phase 4 (P4.1–P4.3)                                                           |
| 15  | `/mcp/content-genius/` — "Brand Vault management", "knowledge graph … available in every namespace"                                                                                                                                                                                                                                     | `project-context.ts` (`get_project_context`, `update_project_context`), `project-website.ts` (`research_project_website`, `save_project_website_setup`) — shared prose memory, not a Brand Vault                                                                                                                                                                                       | No structured Brand Vault / knowledge-graph entities, no per-brand voice/asset schema                                                                             | backlog (project context covers the minimal need)                             |
| 16  | `/mcp/rb/` — "Report Builder tools: custom report creation, management, and email configuration"; Help: "create reports, manage templates, and retrieve report outputs"                                                                                                                                                                 | `report-tools.ts` (`save_report`, `list_reports`, `get_report`, `delete_report`), `report-template-tools.ts`, `report-sharing-tools.ts` (`set_report_sharing`), `get-report-format.ts` (`get_report_format`)                                                                                                                                                                           | Report CRUD/templates/sharing exist; no white-label branded share page or weekly report sections                                                                  | Phase 6 (P6.1, P6.2)                                                          |
| 17  | `/mcp/orchestrator/` — "Orchestrator tool - routes requests to the appropriate scoped tool endpoint automatically"; Atlas Agent / NEXT ("SEO action plan … with the most important fix first"); agent API `POST https://agent.searchatlas.com/api/agent/orchestrator/`                                                                  | none in `src/server/mcp/tools/`; agent lives in `src/server/features/agent/{instructions,tools,runAgent,AgentService}.ts` (not exposed as an MCP tool)                                                                                                                                                                                                                                 | No MCP-callable action-plan/orchestrator tool; no persona wiring visibility/audit/brief; no "you approve changes" flow                                            | Phase 5 (P5.1, P5.2)                                                          |
| 18  | `/mcp/gsc/` — "performance data retrieval and site event management"                                                                                                                                                                                                                                                                    | `search-console-tools.ts` (`get_search_console_performance`, `inspect_urls`), `google-connection-tools.ts` (`list_search_console_sites`, `set_search_console_site`), `widget-tools.ts` (`show_search_console_performance`)                                                                                                                                                             | Site-event mark/track (GSC Events) not implemented                                                                                                                | backlog                                                                       |
| 19  | `/mcp/indexer/` — "URL indexing and sitemap management via OTTO projects"                                                                                                                                                                                                                                                               | `submit-indexnow-urls.ts` (`submit_indexnow_urls`)                                                                                                                                                                                                                                                                                                                                     | No sitemap management tool                                                                                                                                        | backlog                                                                       |
| 20  | `/mcp/local-seo-gbp/` — "9 tools for Google Business Profile reviews: list reviews, AI-generate replies, publish/unpublish replies, review stats, and automation settings"; marketing "Check my Google Business Profile"                                                                                                                | `local-seo-tools.ts` (`get_business_profile`, `get_business_reviews`, `get_business_updates`, `list_business_categories`, `get_local_rank_grid`), `dataforseo-research-tools.ts` (`search_local_businesses`, `get_local_serp_results`, `get_google_business_questions`)                                                                                                                | Read-only GBP data; no AI review replies, no publish, no post/review automation                                                                                   | out of scope v1 (§3)                                                          |
| 21  | `/mcp/local-seo-heatmaps/` — "business setup, grid configuration, keyword tracking, snapshots, and analytics"                                                                                                                                                                                                                           | `local-seo-tools.ts` (`get_local_rank_grid`), `get-local-rank-tracker.ts` (`get_local_rank_tracker`)                                                                                                                                                                                                                                                                                   | Grid tracking exists; no snapshot history/analytics tool                                                                                                          | backlog                                                                       |
| 22  | `/mcp/local-seo-citations/` — "NAP citation scanning, results checking, and aggregator network submission"                                                                                                                                                                                                                              | none                                                                                                                                                                                                                                                                                                                                                                                   | Whole capability absent                                                                                                                                           | out of scope v1 (§3)                                                          |
| 23  | `/mcp/linklab/` — "LinkLab publisher marketplace: browse publishers and manage guest post placements"; marketing "Find sites that should link to us"                                                                                                                                                                                    | none — `backlink-provider.ts` is data-provider plumbing only                                                                                                                                                                                                                                                                                                                           | Marketplace / placement purchasing absent                                                                                                                         | out of scope v1 (§3)                                                          |
| 24  | `/mcp/cloud-stack/` — "11 tools … create, build, publish, list, update, delete cloud stacks and templates"; `cs_create`, `cs_build`                                                                                                                                                                                                     | none                                                                                                                                                                                                                                                                                                                                                                                   | Absent                                                                                                                                                            | out of scope v1 (§3)                                                          |
| 25  | `/mcp/press-release/` and `/mcp/digital-pr/` — "9 tools for digital PR outreach: campaign management, email templates, sending settings, project listing, and linked email accounts"; Signal Genesys distribution                                                                                                                       | none                                                                                                                                                                                                                                                                                                                                                                                   | Absent                                                                                                                                                            | out of scope v1 (§3)                                                          |
| 26  | `/mcp/social-hub/` — "social media post scheduling, AI content generation, and publishing"                                                                                                                                                                                                                                              | none                                                                                                                                                                                                                                                                                                                                                                                   | Absent                                                                                                                                                            | out of scope v1 (§3)                                                          |
| 27  | `/mcp/otto-ppc/` — "Google Ads campaign management via OTTO PPC: campaign creation, keyword targeting, ad management, and performance analytics" / Smart Ads                                                                                                                                                                            | none                                                                                                                                                                                                                                                                                                                                                                                   | Absent                                                                                                                                                            | out of scope v1 (§3)                                                          |
| 28  | `/mcp/website-studio/` — "AI website creation, landing page management, and publishing"                                                                                                                                                                                                                                                 | none                                                                                                                                                                                                                                                                                                                                                                                   | Absent                                                                                                                                                            | out of scope v1 (§3)                                                          |
| 29  | `Core: Projects` ("create, list, update, delete projects")                                                                                                                                                                                                                                                                              | `create-project.ts`, `list-projects.ts` (`list_projects`), `archive-project.ts`, `project-website.ts`, `project-context.ts`                                                                                                                                                                                                                                                            | None material (we archive rather than hard-delete)                                                                                                                | — (covered)                                                                   |
| 30  | Shared "common tools" (Brand Vault, Knowledge Graph, billing) in every namespace                                                                                                                                                                                                                                                        | `whoami.ts` (`whoami` — account, mode, scopes, remaining credits), `project-context.ts`                                                                                                                                                                                                                                                                                                | No knowledge-graph tool; billing/credit read exists via `whoami`                                                                                                  | backlog                                                                       |
| 31  | Transport/auth: OAuth 2.1 + `X-API-KEY` + JWT bearer for namespaces; 21 scope endpoints; `/mcp/lite/`; 40 rpm                                                                                                                                                                                                                           | `/mcp` route (`src/server/mcp/context.ts`), `transport.ts`, `oauth-provider.ts`, `api-key-auth.ts`                                                                                                                                                                                                                                                                                     | No per-product namespace endpoints, no `/mcp/lite/` subset or tool search, no unauthenticated community endpoint, no documented per-key rate-limit header         | backlog (not required by plan)                                                |
| 32  | `/mcp/gsc/` Google Analytics / Google Ads / Facebook Ads integrations (GSC tag descriptions)                                                                                                                                                                                                                                            | `analytics-tools.ts` (11 tools: `get_analytics_organic_overview`, `get_google_analytics_page_performance`, `get_analytics_conversions`, `get_search_opportunities`, …), `google-connection-tools.ts` (GA4 property binding)                                                                                                                                                            | GA4 covered; Google Ads / Facebook Ads account data not covered                                                                                                   | out of scope v1 (§3)                                                          |

Rows 1–32: 32 comparison rows (28 distinct capabilities plus transport/extra-analytics rows).

---

## 3. What their MCP does that we deliberately will NOT clone (v1)

From the plan (§Risks #7) and their public scope list — excluded to keep v1 to "LLM Visibility +
OTTO fixes + Content Genius-lite + Agent action plan + white-label reports":

1. **OTTO PPC / Smart Ads** (`/mcp/otto-ppc/`, Google Ads campaign creation, budgets, RSA ad
   content, negative keywords, PPC audit pillars; plus Facebook Ads in the GSC scope). Needs Google
   Ads / Meta app credentials and ad-account data we do not have.
2. **GBP Galactic automation** (`/mcp/local-seo-gbp/` write tools: AI review replies,
   publish/unpublish, post automation; `/mcp/local-seo-citations/` NAP submission to aggregator
   networks; `/mcp/local-seo-heatmaps/` snapshots beyond our existing grid read). OAuth to Google
   Business Profile and paid citation networks are out of scope. We keep **read-only** GBP tools
   (`local-seo-tools.ts`).
3. **Website Studio** (`/mcp/website-studio/`: AI site/landing-page builder, multi-page projects,
   custom domains/SSL, CDN publishing, lead forms, webhooks, credits).
4. **Social Hub** (`/mcp/social-hub/`: post scheduling, AI captions/images, publishing).
5. **Cloud Stack / Signal Genesys / Press Releases / Digital PR** (`/mcp/cloud-stack/`,
   `/mcp/press-release/`, `/mcp/digital-pr/`: paid cloud-provider backlink content, press-release
   distribution, outreach campaigns with linked email inboxes).
6. **LinkLab publisher marketplace** (`/mcp/linklab/`: browse publishers, buy/manage guest post
   placements). We only read backlink data; we do not run a marketplace.
7. **Authority Building scope** (`/mcp/authority-building/`) as a separate product surface beyond
   the above.
8. **OTTO install / diagnostics / schema deploy / CMS push** (`Indexer`, `OTTO Schema`,
   `OTTO Install & Diagnostics`, `Universal CMS` connectors, WordPress plugin heartbeats). Our
   audit is a crawl-and-report; we do not deploy code, Cloudflare Workers, or write to customer
   CMS/sites in v1. Fix output ships as a **fix pack** for a human to apply.
9. **The 220–500-tool breadth itself**: ~21 namespaces, unauthenticated community endpoint
   (`/api/v1/mcp/community`), `/mcp/lite/` auto-discovery layer, and per-product namespace auth
   (JWT bearer). We keep one `/mcp` endpoint + OAuth/API key, and grow the catalog only through
   the phases above.
10. **AI visibility sentiment analysis** (see table row 5): not in their out-of-scope list, but not
    in our current plan either — flagged as backlog, not silently promised.

---

## 4. Takeaways for the clone

- Our transport/auth already matches theirs (`/mcp`, OAuth + `x-api-key`); do not rebuild it.
  No need for `/mcp/lite/` or namespaces at 100-ish tools; their own docs show the full catalog at
  ~500 tools breaks ChatGPT — a useful warning for our future catalog growth.
- The three genuinely differentiating, publicly documented gaps map exactly to the plan's phases:
  **Phase 3** ranked fix packs + `audit_top_fixes`; **Phase 4** content brief + coverage +
  `content_brief`; **Phase 5** agent action-plan / orchestrator; **Phase 2** engines + citation
  scoring/win-back; **Phase 6** white-label report branding.
- Public docs give capability scope, not a tool-by-tool contract. Any tool names beyond
  `otto_find_project_by_hostname`, `cs_create`, `cs_build` would require an authenticated
  `tools/list` (not done, per passive rule) or we define our own names in `spec.md`.
