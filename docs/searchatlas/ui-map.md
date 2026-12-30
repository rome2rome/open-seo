# SearchAtlas Dashboard UI Map (public chunks, passive)

> Task P0.3 — passive reverse engineering of `dashboard.searchatlas.com` public
> HTML shell + public static JS chunks. No authentication, no private APIs, no
> scanning. Date: 2026-12-30 (EET). Script:
> `scripts/searchatlas/extract_routes.py`; raw run captured in
> `/root/.hermes/cache/scratch/sa-probe/extract_run1.txt`; evidence chain:
> `/root/reverse-skill/work/searchatlas-clone/evidence/E-01-chunks.md`.

## 1. Method and what was fetched

- Two public HTML shells were fetched with a browser User-Agent:
  `https://dashboard.searchatlas.com/` (20,530 bytes, HTTP 200) and
  `https://dashboard.searchatlas.com/register/` (20,368 bytes, HTTP 200).
- Their `<script src>` tags point at 44 public files under
  `https://static-assets.searchatlas.com/_next/static/...` (43 chunks + the
  Next.js `_buildManifest.js`, `_clientMiddlewareManifest.js`,
  `_ssgManifest.js`). Total: **1,848,303 bytes**, all HTTP 200, fetched at
  1 request/second, 2026-12-30 20:52–20:53 EET.
- A follow-up passive read fetched the page-entry manifests referenced by
  `_buildManifest.js` and 81 bundle chunks for `/home`, `/llm-visibility/[...id]`,
  `/site-audit-v2/[id]`, `/create-project` (4,272,871 bytes, 20:54–20:56 EET).
  Those chunks are where the screen-level labels and kebab-menu strings below
  come from. They are also public static assets referenced by the public build
  manifest; nothing authenticated was requested.

The script's regex extraction printed:

```
44 public chunks
36 ROUTE lines
29 LABEL lines
```

## 2. What the public chunks reveal

### 2.1 Routes printed by `extract_routes.py` (all 36)

```text
/ai-agent-status/
/ai-recommendations
/content
/content/content-planner
/content/content-planner-public
/content/content-planner/public
/content/onpage-audit
/content/onpage-audit-public
/content/onpage-audit/detail-public
/content/onpage-audit/public
/content/quest
/content/semantic-grader
/content/semantic-grader-public
/content/seo-content-assistant
/content/seo-content-assistant-public
/content/seo-content-assistant/
/content/topical-maps
/partners/ghl/local-seo-heatmaps/details
/partners/ghl/seo-detail-page
/partners/ghl/site-projects
/pricing
/pricing-agency
/processing
/profile
/public/site-audit-v2
/report-builder
/report-builder/
/report-builder/detail
/report-builder/full-report
/report-builder/full-report-pdf
/report-builder/full-report-public
/report-builder/full-report-v2
/report-builder/full-report-v2-pdf
/report-builder/full-report-v2-public
/report-builder/projects-list
/settings
```

The regex is deliberately narrow (`/(p|projects|keywords|audits?|visibility|ai|reports?|content|settings|agent)...`),
so this is a _sample_ of routes, not the whole app. See 2.4 for the much larger
route inventory exposed by the same public chunks.

### 2.2 Labels printed by `extract_routes.py` (all 29)

```text
AI Visibility
AI Visibility Credits
AI Visibility Projects
AI Visibility Queries
Content
Content Assistant
Content Blueprints and GOLIATH
Content Decay Refresh
Content Genius
Content Inventory & Health Digest
Content planner
Content plans limit
Content-Type
LLM Visibility
Project
Project Creation
Projects limit
Rank Tracker
Report
Report Builder
Report Builder (AI Storytelling)
Reports
Reports with your logo, not ours (select plans)
Settings
Settings Updated Successfully
Site Audit
Site Audit Pages
Site Auditor
Tracked Keywords
```

### 2.3 Build manifest: the full public route inventory

`_buildManifest.js` (a public file, 310,881 bytes) contains Next.js route
entries for the whole dashboard. It lists **430 route patterns**, of which
**407 are non-API app routes** (23 are `/api/*`). This is the authoritative
public map of their screen tree, though it does not tell us which features are
gated by plan or by auth.

Largest top-level groups (non-API route patterns):

| Prefix                                   | Route patterns | Examples                                                                                                                                                                                                                                                                                                                                                                                                                                                |
| ---------------------------------------- | -------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `/site-explorer`                         | 74             | `detail`, `keywords`, `pages`, `backlinks`, `competitors`, `brand-radar`, `llm-visibility`, `google-page`, `facebook-ads`, `topical-dominance` — most with `-v2` and `-public` variants                                                                                                                                                                                                                                                                 |
| `/site-audit`                            | 36             | `overview`, `issues-page`, `page-explorer`, `content-velocity`, `pruning-page`, `site-visualization/3d-crawl-diagram`, `sitewide-data`, `email-alerts`, `alerts-page`                                                                                                                                                                                                                                                                                   |
| `/gbp-galactic`                          | 32             | `overview`, `gbp-audit`, `gbp-projects`, `local-citations`, `local-search-results`, `local-seo-heatmaps`, `media-library`, `my-tasks`, `posts`, `ranking-factor-matrix`, `reviews`, `ai-visibility`                                                                                                                                                                                                                                                     |
| `/gsc`                                   | 32             | `overview`, `keywords`, `pages`, `backlinks`, `reports/{all-keywords,all-pages,cannibalization-report,distance-striking-keywords,long-tail-keywords,low-ctr-pages,low-ctr-query,new-keywords,new-pages,questions,search-intent,thin-content,winner-and-loser,...}`, `sites-list`, `site-structure`                                                                                                                                                      |
| `/content`                               | 21             | `content-planner`, `onpage-audit`, `seo-content-assistant`, `semantic-grader`, `topical-maps`, `quest` (+ public variants)                                                                                                                                                                                                                                                                                                                              |
| `/outreach`                              | 20             | `campaigns`, `cloud-stacks`, `inbox`, `conversations`, `marketplace`, `press-release`, `templates`, `warmup`, `overview`                                                                                                                                                                                                                                                                                                                                |
| `/research` + `/research-v2`             | 30             | `keyword-researcher`, `keyword-magic-tool`, `keyword-gap-analysis`, `keyword-rank-tracker` (+ public variants)                                                                                                                                                                                                                                                                                                                                          |
| `/site-audit-v2`                         | 11             | `[id]/{issues,page-explorer,alerts-page,content-velocity,crawl-logs,page-pruning,site-visualization}`                                                                                                                                                                                                                                                                                                                                                   |
| `/seo-automation-v3` + `/seo-automation` | 13             | `create-project`, `[uuid]/{installation-guide,crawl-monitoring,filter-by-url,task-v2}`, `tasks`, `overview`                                                                                                                                                                                                                                                                                                                                             |
| `/report-builder`                        | 8              | `detail`, `projects-list`, `full-report`, `full-report-v2`, `-pdf`, `-public`                                                                                                                                                                                                                                                                                                                                                                           |
| `/llm-visibility`                        | 4              | `/llm-visibility`, `/llm-visibility/[...id]`, `/llm-visibility/add-domain`, `/llm-visibility/fact-check`                                                                                                                                                                                                                                                                                                                                                |
| `/brand-vault`                           | 3              | `/brand-vault`, `/brand-vault/[vaultUuid]/[[...section]]`, public share                                                                                                                                                                                                                                                                                                                                                                                 |
| `/billing`                               | 4              | `/billing`, `/billing/credits`, `/billing/bonus-choice`, `/billing/uc-calculator`                                                                                                                                                                                                                                                                                                                                                                       |
| Others                                   | —              | `/home`, `/home-v4`, `/home-v5`, `/create-project`, `/onboarding*`, `/register/brain`, `/atlas-brain`, `/coworker`, `/task-v2`, `/notifications`, `/settings`, `/agency-settings`, `/tutorials`, `/connect/[slug]`, `/app-hub`, `/website-studio`, `/social-media-scheduler`, `/google-ads-automation`, `/ads-studio`, `/url-indexer`, `/schema`, `/bulk-*`, `/client-approval`, `/pricing*`, `/checkout`, `/choose-plan*`, `/login`, `/register`, etc. |

### 2.4 Navigation, screen labels, and feature taxonomy

From the shell/feature chunks (notably `2k4a6yfiaih2-.js` and
`2c1nr-l5x_azu.js`):

- **Feature → display-name map** (used for nav/telemetry): `otto:"OTTO"`,
  `llm_visibility:"LLM Visibility"`, `site_explorer:"Site Explorer"`,
  `keyword_explorer:"Keyword Explorer"`, `rank_tracker:"Rank Tracker"`,
  `site_audit:"Site Audit"`, `backlink_research:"Backlink Research"`,
  `authority_builder:"Authority Builder"`, `report_builder:"Report Builder"`,
  `local_seo:"Local SEO"`, `social_media:"Social Media Scheduler"`,
  `competitor_research:"Competitor Research"`, `bulk_tools:"Bulk Tools"`,
  `url_indexer:"URL Indexer"`, `schema_generator:"Schema Generator"`,
  `billing:"Billing"`, `settings:"Settings"`, `onboarding:"Onboarding"`,
  `auth:"Sign In"`, `home:"Dashboard"`, `ai_agent:"AI Agent"`,
  `ads_studio:"Ad Studio"`, `project_creation:"Project Creation"`,
  `notifications:"Notifications"`, `integrations:"Integrations"`,
  `white_label:"White Label"`, `topical_authority:"Topical Authority"`,
  `website_builder:"Website Studio"`, `brand_vault:"Brand Vault"`,
  `app_ecosystem:"App Ecosystem"`, `app_hub:"App Hub"`,
  `task_manager:"Task Manager"`, `tutorials:"Tutorials"`,
  `client_approval:"Client Approval"`.
- **Route → feature attribution** is encoded as regex tables in the same
  chunk (e.g. `/llm-visibility` → `llm_visibility`, `/seo-automation` →
  `otto`, `/site-explorer` → `site_explorer`, `/content/` →
  `content_assistant`, `/research*` keyword tools → `keyword_explorer`,
  `/keyword-rank-tracker` → `rank_tracker`, `/site-audit` → `site_audit`,
  `/report-builder` → `report_builder`, `/gbp-galactic` → `local_seo`,
  `/brand-vault` → `brand_vault`, `/white-label` → `white_label`).
- **Dashboard / project list** (`/home`, `00bh0mt67agau.js`,
  `2sbnjkg_sgo41.js`): an "Agent Hub"-style home ("Agent Hub |"), a project
  portfolio table with columns **Favorite, Project, Status, Traffic, Keywords,
  AI Vis., Ref. Domains, {OTTO} Score, Actions**, plus "Add New Project"
  ("Create New Project"), project status "Setup x/y", "Imported" badge, and
  metric cards linking into Site Explorer / LLM Visibility. The dashboard
  metric cards include **AI Visibility Score**, **LLM Sentiment**, **Tracked
  Keywords**, **Search Visibility**, **Keywords in Top 10**, **Site Health**,
  **Local SEO / Map**, plus "Search Analytics".
- **LLM Visibility screen** (`/llm-visibility/[...id]`,
  chunk `3zhz1k69g1ene.js`): seven tabs:
  **1 Summary, 2 Visibility, 3 Sentiment, 4 Topics & Queries,
  5 Prompt Simulator, 6 Agent Analytics, 7 Fact Check**. Related labels:
  "AI Visibility for <country>", "Country indicator", "Current" project
  badge, "Create New Project", "Ready to monitor your AI Visibility?",
  "Configure your settings in the app…", "Manage Settings", "Back to App",
  "Upgrade plan", "Buy Top-Up", "Billed as Universal Credits: ~N UC per
  month · M UC available", query filters All / Broad / Branded. The feature is
  called both "LLM Visibility" (nav/legacy) and "AI Visibility" (product copy).
- **Site Audit screen** (`/site-audit`, `/site-audit-v2/[id]`): sub-screens
  **overview, issues, sitewide-data, page-explorer, content-velocity,
  page-pruning, site-visualization, email-alerts, alerts-page** (with v2
  crawl-logs). Severity buckets **Critical / Attention / Notice**
  (internal keys error/warning/notice); health grades **Healthy / Needs work /
  Critical** (score thresholds 70 / 50); "Open Crawl Logs"; "Crawl coverage";
  "Atlas Agent" appears as the default agent name with a "Fix with Agent"
  action (`agentName="Atlas Agent"`).
- **OTTO / SEO automation** (`/seo-automation-v3`, `/seo-automation-v3/[uuid]`):
  sub-routes `installation-guide`, `crawl-monitoring`, `filter-by-url`,
  `task-v2`, `tasks`, `create-project`; labels "OTTO", "OTTO project created",
  "Finish installing OTTO", "Install OTTO", "OTTO AI grade", "OTTO Score",
  `Recommendations`; default agent name can be white-labeled
  (`whitelabelOtto` → `aiAssistantDisplayName`, fallback "Atlas Agent").
- **Content Genius / content tools** (`/content/*`): routes and labels for
  **Content Planner**, **SEO Content Assistant**, **Semantic Grader**,
  **On-Page Audit**, **Topical Maps**, **QUEST**; labels "Content Genius",
  "Content Assistant", "Content Blueprints and GOLIATH", "Content Decay
  Refresh", "Content Inventory & Health Digest", "Content plans limit".
- **Report Builder** (`/report-builder/*`): "Report Builder",
  "Report Builder (AI Storytelling)", "full-report", `full-report-v2`,
  PDF/public variants, `projects-list`, "Reports with your logo, not ours
  (select plans)".
- **White label / agency**: "White Label", "White Label Dashboard",
  "White label setup", "Open White Label Setup", "White-label dashboards and
  reporting", `/agency-settings`.
- **Billing**: "Billing", "Billing Payment Issue", "Plan Limits",
  "Universal Credits", "Buy Top-Up", "Upgrade plan", "All Plans", "See All
  Plans", `/billing/uc-calculator`, `/billing/credits`, `/choose-plan*`,
  `/checkout`.

### 2.5 Kebab menus ("More actions") observed

- **Agent Hub project table** (`00bh0mt67agau.js`): each row has a
  `title="More actions"` / `aria-label="More actions for <domain>"` button
  opening a dropdown with **Refresh** and **Delete** (delete is red, opens a
  "Delete Project" confirmation dialog: "Delete <project> from Your
  Portfolio?"). The row itself is clickable ("Open project details for
  <domain>"), has a favorite star ("Add to favorites" / "Remove from
  favorites") and a "Setup x/y" status pill.
- **Project cards** (`2sbnjkg_sgo41.js`): a `faEllipsisVertical` button with
  `aria-label="More actions for <domain>"` whose menu contains **Delete
  Project** (trash icon, red), with a "Delete Project" confirmation modal.
  The card also carries **Refresh Data** ("Refreshing Data..."), **Site
  Audit**, and **Create Project** buttons.
- So the observed project-level kebab items are just **Refresh** and
  **Delete** (older UI: **Delete Project**); no Rename / Duplicate / Archive /
  Share / Transfer string was found in the fetched chunks.

## 3. What is NOT visible (honest coverage limits)

- **Authenticated areas were never accessed.** No login, cookies, tokens, or
  API calls were used; everything above comes from public HTML/JS and the
  public build manifest. Screen data, permissions, plan gating, empty states
  that require an account, and server behavior beyond string literals are not
  verified.
- **Minified, partially code-split JS.** The 44 shell chunks contain shared
  runtime/feature code; the 81 bundle chunks cover only four page bundles
  (`/home`, `/llm-visibility/[...id]`, `/site-audit-v2/[id]`,
  `/create-project`). Other screens (Content Genius editors, Report Builder,
  Brand Vault, GBP Galactic, GSC reports, Outreach, Website Studio, Smart Ads,
  Social Scheduler) are known only from route/label strings and manifests, not
  from their UI code.
- **No route → component ownership** is guaranteed by the manifest alone; a
  route existing in `_buildManifest.js` does not imply it is enabled for a
  given plan/account.
- **Exact visual design, layout details, and API payload shapes** are not
  derivable from these chunks; the clone should use functionality/structure,
  not copied code/branding.
- The script's ROUTE regex is intentionally narrow; the 36 routes printed are
  not exhaustive. The much larger list in 2.3 is the more complete picture.
- Onboarding/marketing strings, i18n translations (es/fr/eo/pt), and
  white-label replacement strings are present but were not treated as
  product requirements.

## 4. Mapping: SearchAtlas screen → OpenSEO fork route file

Paths below are in `/root/open-seo-analysis`. "Covered" means a matching
screen/feature exists in the fork, not that it is pixel-identical.

| SearchAtlas area / route(s)                                                                                                                                                                                                                  | SearchAtlas labels                                                                                                                                                                                               | OpenSEO route file(s)                                                                                                                                                                                                                                 | Status                 | Notes / gap                                                                                                                                                                                                                                                                               |
| -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ---------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Dashboard / project list — `/home`, `/home-v4`, `/home-v5`, `/create-project`                                                                                                                                                                | Dashboard, Agent Hub, Projects, Project Creation, Create New Project, Add New Project                                                                                                                            | `src/routes/_app/index.tsx` (redirect to last project), `src/routes/_app/projects.tsx` (Projects list + archive + create modal), `src/routes/_app/p/$projectId/index.tsx` (project dashboard)                                                         | **Covered (core)**     | Their home is an Agent Hub/portfolio table with cross-project KPIs; ours is a workspace project list + per-project dashboard. Cross-project metrics/portfolio view is a gap (optional).                                                                                                   |
| Atlas Agent / AI Agent — `/ai-agent`, `/atlas-brain`, `/coworker`, `/task-v2`, `/shared/session/*`                                                                                                                                           | Atlas Agent, AI Agent, Agent Hub, Playbooks, Routines                                                                                                                                                            | `src/routes/_app/agent.tsx` (Agent chat), `src/routes/_app/ai.tsx` (**Agent setup / MCP setup, not AI Visibility**)                                                                                                                                   | **Partially covered**  | Agent chat exists; action-plan persona + approve flow is Phase 5 (P5.1/P5.2). `ai.tsx` is agent/MCP setup and maps to their `/settings`/connectors, not LLM Visibility.                                                                                                                   |
| LLM Visibility — `/llm-visibility`, `/llm-visibility/[...id]`, `/llm-visibility/add-domain`, `/llm-visibility/fact-check`, `/site-explorer/llm-visibility`, `/go/ai-visibility`                                                              | LLM Visibility, AI Visibility, AI Visibility Projects/Credits/Queries, AI Visibility Score, LLM Sentiment, Prompt Simulator, Agent Analytics, Fact Check, Topics & Queries                                       | `src/routes/_app/p/$projectId/ai-visibility.tsx` (layout), `.../ai-visibility/index.tsx` (tracking), `.../ai-visibility/research.tsx`, `.../ai-visibility/prompts/$promptId.tsx`, `.../prompt-explorer.tsx`                                           | **Partially covered**  | Ours has Research / Explorer / Tracking tabs. Their 7 tabs (Summary, Visibility, Sentiment, Topics & Queries, Prompt Simulator, Agent Analytics, Fact Check) are not all present: IDs/citations exist; sentiment, prompt simulator, fact-check, agent analytics are gaps (Phase 2, P2.3). |
| OTTO / SEO automation — `/seo-automation`, `/seo-automation-v3`, `/seo-automation-v3/[uuid]/*`, `/seo-automation-v3/tasks`                                                                                                                   | OTTO, OTTO Score, SEO automation, Recommendations, Fix with Agent, installation guide, crawl monitoring, filter by URL, tasks                                                                                    | `src/routes/_app/p/$projectId/audit/index.tsx` + audit feature modules (no dedicated OTTO route yet)                                                                                                                                                  | **Gap**                | Fix recommendation map, fix packs, OTTO tab and `audit_top_fixes` are Phase 3 (P3.1–P3.4).                                                                                                                                                                                                |
| Site Audit — `/site-audit/*`, `/site-audit-v2/[id]/*`                                                                                                                                                                                        | Site Audit, Site Auditor, Site Audit Pages, Critical / Attention / Notice, Site Health, Page Explorer, Crawl Logs, Content Velocity, Page Pruning, Site Visualization, Sitewide Data, Email Alerts               | `src/routes/_app/p/$projectId/audit/index.tsx`, `src/routes/_app/p/$projectId/audit/issues/$resultId.tsx`                                                                                                                                             | **Partially covered**  | Core audit + issue detail exist. Site Explorer-style audit subpages (content velocity, pruning, 3D crawl visualization, email alerts) and v2 are gaps.                                                                                                                                    |
| Keyword Research — `/research/*`, `/research-v2/*` (keyword-researcher, keyword-magic-tool, keyword-gap-analysis)                                                                                                                            | Keyword Research, Keyword Explorer, Keyword Magic, Keyword Gap Analysis, Tracked Keywords, Keywords                                                                                                              | `src/routes/_app/p/$projectId/keywords.tsx` (Research), `.../saved.tsx` (Saved Keywords)                                                                                                                                                              | **Partially covered**  | Core research + saved keywords covered; keyword gap / magic tools not present.                                                                                                                                                                                                            |
| Rank Tracker — `/research/keyword-rank-tracker`, `/research-v2/keyword-rank-tracker`                                                                                                                                                         | Rank Tracker, Tracked Keywords, Search Visibility, Keywords in Top 10                                                                                                                                            | `src/routes/_app/p/$projectId/rank-tracking.tsx`, `.../rank-tracking/index.tsx`, `.../rank-tracking/$configId.tsx`                                                                                                                                    | **Covered (core)**     | Sidebar splits Google Search vs Google Maps; maps/local rank tracking is in Phase? — local-seo route exists separately.                                                                                                                                                                   |
| Site Explorer — `/site-explorer/*` (detail, keywords, pages, backlinks, competitors, position-changes, brand-radar, google-page, facebook-ads, subdomains, topical-dominance, llm-visibility)                                                | Site Explorer, Backlinks, Brand Radar, Competitors, Position Changes, Topical Dominance                                                                                                                          | `src/routes/_app/p/$projectId/domain.tsx` (Domain Overview), `.../backlinks.tsx` (Backlinks), `.../brand-lookup.tsx` (brand lookup), `.../keywords.tsx`                                                                                               | **Partially covered**  | Domain Overview + Backlinks covered. Competitors, pages, position changes, brand radar, ad-transparency pages are gaps / out of v1 scope.                                                                                                                                                 |
| Content Genius — `/content/content-planner`, `/content/seo-content-assistant`, `/content/semantic-grader`, `/content/onpage-audit`, `/content/topical-maps`, `/content/quest`                                                                | Content Genius, Content Assistant, Content Planner, Semantic Grader, On-Page Audit, Topical Maps, QUEST, Content Blueprints and GOLIATH                                                                          | (no content route in the fork yet)                                                                                                                                                                                                                    | **Gap**                | Phase 4 (content briefs, coverage scoring, article generation). `src/server/features/content/` does not exist yet.                                                                                                                                                                        |
| Report Builder / Reports — `/report-builder/*`, `/go/view-report`, `/report-builder/full-report*`                                                                                                                                            | Reports, Report Builder, Report Builder (AI Storytelling), Reports with your logo, not ours                                                                                                                      | `src/routes/_app/p/$projectId/reports/index.tsx`, `.../reports/$reportId.tsx`, `.../reports/templates.tsx`, public share routes `src/routes/r/$reportId.ts`, `src/routes/s/$token/*`                                                                  | **Covered (core)**     | Reports list/detail/templates + public share exist. AI Storytelling / executive-summary AI variants and full-report-v2 are gaps.                                                                                                                                                          |
| Brand Vault — `/brand-vault`, `/brand-vault/[vaultUuid]/*`                                                                                                                                                                                   | Brand Vault, Brand Vaults, brand signals limit                                                                                                                                                                   | `src/routes/_app/p/$projectId/brand-lookup.tsx` (closest existing brand surface)                                                                                                                                                                      | **Gap**                | Brand Vault is a content/brand-asset store (Phase 4/6 adjacent); brand-lookup is a different feature.                                                                                                                                                                                     |
| GBP Galactic / Local SEO — `/gbp-galactic/*`, `/local-seo`, `/local-search-results`, `/local-citations`                                                                                                                                      | GBP, Local SEO, local citations, local heatmaps, ranking factor matrix, reviews, posts, media library                                                                                                            | `src/routes/_app/p/$projectId/local-seo.tsx`, `.../local-seo/index.tsx`, `.../local-seo/$trackerId.tsx`                                                                                                                                               | **Partially covered**  | Local rank tracking exists; GBP audit/posts/reviews/citations management is out of v1 or backlog.                                                                                                                                                                                         |
| Google Search Console — `/gsc/*`                                                                                                                                                                                                             | GSC, Search Console, Google Search Console, reports (clicks, queries, pages, cannibalization, striking distance, long-tail, low CTR, new keywords/pages, thin content, questions, search intent, winners/losers) | `src/routes/_app/p/$projectId/search-performance.tsx`                                                                                                                                                                                                 | **Partially covered**  | Search performance view exists; the 15+ GSC report pages are gaps (could be lightweight follow-ups).                                                                                                                                                                                      |
| Billing / credits / pricing — `/billing`, `/billing/credits`, `/billing/uc-calculator`, `/pricing*`, `/checkout*`, `/choose-plan*`                                                                                                           | Billing, Plan Limits, Universal Credits, Buy Top-Up, Upgrade plan, All Plans, See All Plans                                                                                                                      | `src/routes/_app/billing.tsx`, `src/routes/_app/billing_.fix-payment.tsx` (+ billing feature modules, `billing/researchSpend.ts`)                                                                                                                     | **Partially covered**  | Plan/subscription page exists; UC calculator / credits breakdown / SearchAtlas-specific add-ons are not cloned (YAGNI).                                                                                                                                                                   |
| Settings / integrations / agency — `/settings`, `/agency-settings`, `/integrations/*`, `/connect/[slug]`                                                                                                                                     | Settings, Integrations, Project Creation, Agency settings                                                                                                                                                        | `src/routes/_app/settings.tsx`, `src/routes/_app/settings/index.tsx`, `src/routes/_app/settings/organization.tsx`, `src/routes/_app/p/$projectId/settings.tsx`, `.../settings/index.tsx`, `.../settings/integrations.tsx`, `.../settings/context.tsx` | **Covered (core)**     | Account/project settings + integrations covered. Agency settings / white-label settings are Phase 6 gaps.                                                                                                                                                                                 |
| White Label — `/white-label`, `/agency-settings`                                                                                                                                                                                             | White Label, White Label Dashboard, White label setup, Open White Label Setup                                                                                                                                    | `src/routes/_app/settings/organization.tsx` (closest), reports/email branding modules                                                                                                                                                                 | **Gap**                | Phase 6 (P6.1) branding settings.                                                                                                                                                                                                                                                         |
| Auth / onboarding — `/login`, `/register`, `/forgot-password`, `/reset-password`, `/verify-email`, `/onboarding*`, `/register/brain`                                                                                                         | Sign In, Onboarding, Continue Signing Up, Create My Account, Activate Your Account, Logout in progress                                                                                                           | `src/routes/_auth.tsx`, `_auth.sign-in.tsx`, `_auth.sign-up.tsx`, `forgot-password.tsx`, `reset-password.tsx`, `verify-email.tsx`, `_authenticated.onboarding.index.tsx`                                                                              | **Covered (core)**     | Auth/onboarding lifecycle exists in fork; Brain/onboarding-1on1 nuances are not cloned.                                                                                                                                                                                                   |
| Tutorials / notifications / support — `/tutorials`, `/notifications`, `/support`                                                                                                                                                             | Tutorials, Notifications, Contact Support                                                                                                                                                                        | `src/routes/_app/support.tsx`; no tutorials/notifications route                                                                                                                                                                                       | **Gap (low priority)** | Not part of the 6 clone modules; support page exists.                                                                                                                                                                                                                                     |
| Out of scope v1 — `/outreach/*`, `/digital-pr/*`, `/social-media-scheduler/*`, `/website-studio/*`, `/google-ads-automation/*`, `/ads-studio/*`, `/app-hub/*`, `/leaderboard*`, `/url-indexer/*`, `/schema`, `/bulk-*`, `/topical-authority` | Outreach/PR, Social, Website Studio, Smart Ads / Google Ads, App Hub, URL Indexer, Schema Generator, Bulk Tools, Topical Authority                                                                               | none                                                                                                                                                                                                                                                  | **Out of scope (v1)**  | Listed in plan risks: intentionally excluded (OAuth credentials/volume/YAGNI). Not part of P0.3 mapping target.                                                                                                                                                                           |

### 4.1 Coverage summary

- **Script-level route/label extraction:** 44 public chunks → 36 ROUTE + 29
  LABEL lines. All 36 routes are listed in §2.1 and reflected in the table
  above; all 29 labels appear in §2.2.
- **Manifest-level route inventory:** 407 non-API app route patterns, grouped
  in §2.3. This is the most complete public view of their navigation, but it
  is still only a route map (no screen data).
- **Mapping coverage:** all clone-relevant modules from the plan are mapped:
  LLM Visibility (partial → P2.3), OTTO (gap → P3), Content Genius (gap →
  P4), Atlas Agent (partial → P5), White Label/Reports (partial → P6), plus
  covered core areas (keywords, rank tracking, site audit, projects, settings,
  billing, auth).
- **Honest bottom line:** the public chunks do **not** reveal authenticated
  screen contents or data; this map is a structural/functional specification
  built from route manifests, feature-label strings, and a handful of public
  page bundles. UI implementation should follow the fork's existing
  patterns, not copy SearchAtlas's code or branding.
