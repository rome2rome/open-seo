# SearchAtlas Public Feature Map

Passive map of Search Atlas functionality, built **only** from public marketing pages fetched on 2026-12-30 (23 captured pages under `docs/searchatlas/pages/`; `searchatlas.com/robots.txt` allows `/`). No auth, no scans, no private data. Every claim below carries the source page file it came from, e.g. `(source: pages/otto-seo.md)`.

**Source files used:** `pages/features.md`, `pages/pricing.md`, `pages/atlas-agent.md`, `pages/otto-seo.md`, `pages/otto-implementer.md`, `pages/otto-pixel.md`, `pages/next.md`, `pages/llm-visibility.md`, `pages/content-genius.md`, `pages/keyword-research-tool.md`, `pages/site-auditor.md`, `pages/on-page-audit-tool.md`, `pages/report-builder.md`, `pages/smart-ads.md`, `pages/meta-ad-studio.md`, `pages/gbp-galactic.md`, `pages/website-studio.md`, `pages/mcp.md`, `pages/link-building-outreach-tool.md`, `pages/search-atlas-vs-all-seo-tools.md`, and the three case-study pages.

**Ground rules for reading this map**

- **Stated** = text explicitly on a fetched page (cited).
- **Inferred** = a "data source assumption" derived from page wording; marked `[inferred]`. These are implementation hypotheses, not vendor statements.
- Prices are monthly, USD; annual billing is advertised at "Save 20%"; every plan has a 7-day trial (source: pages/pricing.md).

---

## Cross-cutting model

### Six routes of work

Search Atlas organizes skills into six routes: **Organic search**, **AI answers**, **Content, pages and social posts**, **Paid ads**, **Local listings**, **Agency reporting and client work**. Atlas Agent plans the work; "Search Atlas skills" run it (source: pages/features.md).

### Automation loop

All work follows a six-step loop (source: pages/features.md):

1. **Connect** — site plus GSC, GA4, Google Business Profile and ad accounts.
2. **Find** — Search Atlas crawler/index plus connected data surface opportunities and issues.
3. **Plan** — Atlas Agent turns a plain-language goal or a Playbook into a workflow (step-by-step approvals in Advanced mode).
4. **Execute** — approved actions run through skills (fixes, content, pages, ads, listings).
5. **Verify** — recrawl/re-measure; "Agent Analytics" ties agent work to what moved.
6. **Self-heal** — supported issues are re-fixed as performance changes; Search Atlas Coworker posts results to the team channel.

### Universal Credits (UC)

"Universal Credits are your plan's monthly execution budget. Every action in Search Atlas (site audits, content generation, keyword tracking, AI visibility queries, publishing, and Borg runs) draws from one shared pool" (source: pages/pricing.md). Plan UC are consumed first, then purchased UC; purchased UC never expire; top-ups cost $1 per 1,000 UC. **Each rank refresh costs 5 UC** and rank checks count refreshes, not unique tracked keywords (source: pages/pricing.md). Hyperdrive credits (HDC) are a separate pool at $1 per credit (source: pages/pricing.md).

### Plan limits (verified against the pricing page)

| Limit                            | Starter $99/mo                        | Growth $199/mo                            | Pro $399/mo                                                                                     | Agency from $999/mo  |
| -------------------------------- | ------------------------------------- | ----------------------------------------- | ----------------------------------------------------------------------------------------------- | -------------------- |
| Universal Credits                | 50,000/mo                             | 120,000/mo                                | 400,000/mo                                                                                      | 1,000,000+/mo        |
| Projects                         | 1                                     | 2                                         | 4                                                                                               | 10+                  |
| Sites powered by OTTO            | 1                                     | 2                                         | 4                                                                                               | 10                   |
| Tracked keywords                 | 2,000                                 | 3,500                                     | 6,000                                                                                           | 50,000               |
| OTTO + Site Audit crawl capacity | 50,000 pages                          | 100,000 pages                             | 10,000,000 pages                                                                                | 100,000,000 pages    |
| LLM Visibility projects          | 1                                     | 2                                         | 4                                                                                               | 1,000,000            |
| AI Visibility credits            | 500                                   | 3,500                                     | 20,000                                                                                          | 50,000               |
| LLM Visibility queries           | not listed                            | 100                                       | 100                                                                                             | 250                  |
| AI platforms                     | "1 project, 2 providers, 500 credits" | ChatGPT, Gemini, Google AI Mode, DeepSeek | 9 platforms: ChatGPT, Gemini, Google AI Mode, Copilot, Perplexity, Claude, Muse, DeepSeek, Grok | same 9 platforms     |
| Meta + Google Ad Studios         | Not included                          | Meta Ads, Google Ads                      | Meta Ads, Google Ads                                                                            | Meta Ads, Google Ads |
| GBP                              | 3                                     | 10                                        | 25                                                                                              | 100                  |
| HDC (Hyperdrive Credits)         | 0                                     | 15                                        | 30                                                                                              | 100                  |
| White-label delivery             | Not included                          | Not included                              | Included                                                                                        | Included             |
| Portfolio operations             | Not included                          | Not included                              | Not included                                                                                    | Included             |
| Priority support eligibility     | Not included                          | Not included                              | Not included                                                                                    | Included             |

(source: pages/pricing.md)

Notes:

- Growth is marked "Recommended"; Growth's "Everything in Starter" list includes ChatGPT, Gemini, Google AI Mode. Pro's "Everything in Growth" adds "Copilot, Perplexity, Claude, Muse & Grok (9 AI platforms)" and white-label dashboards/reporting (source: pages/pricing.md).
- Agency adds client portals + branded dashboards, "Track up to 50,000 keywords", 10 projects, priority support eligibility, and 5 implementation hours on annual plans (source: pages/pricing.md).
- Agency's LLM Visibility row reads "1,000,000 projects / 50,000 credits" in two separate tables on the page (source: pages/pricing.md); treated as a page typo risk, not a benchmark.
- The separate LLM Visibility landing page advertises Starter at "500 AI Visibility Credits (1 provider)" while the pricing page says "1 project, 2 providers, 500 credits" (source: pages/llm-visibility.md, pages/pricing.md). Pricing page is treated as canonical here.
- **Discrepancy flag:** the task context listed Pro GBP as 10 / HDC 15; the fetched pricing page lists **Pro GBP 25 / HDC 30** (Growth is 10 / 15). Verified values are used in the table above (source: pages/pricing.md).

### Every plan also includes

- **Borg** — "A whole team of AI agents that work in the background. They research, build, watch your campaigns and bring you the results to approve"; uses the same Universal Credits, no separate bill; ready-made Borgs listed: "Conversion audit" and "AI search check" (source: pages/pricing.md).
- **Atlas Agent + OTTO SEO**, content/local/authority, any-CMS publishing (source: pages/pricing.md).
- **Search Atlas Coworker** — posts scheduled results in Slack, Microsoft Teams and ClickUp, answers @mentions, connects to 3,000+ external tools and "remembers team context" (source: pages/features.md).
- **Brand Vault** — connected to projects; referenced by Meta Ad Studio for logos/colors/photos/voice (source: pages/pricing.md, pages/meta-ad-studio.md).
- **Models** — "Pulsar and Singularity" on every plan (source: pages/pricing.md).
- **CMS publishing** — every plan connects and publishes to WordPress, Shopify, Webflow and custom stacks (source: pages/pricing.md).
- Publishes studies/median figures: schema fixes +150.5% impressions across 39,876 websites; +67 median keywords gained per site after OTTO SEO fixes; OTTO-run Google Ads 6.8% average CTR vs 5.9% Google baseline; "<15% domain overlap between GPT or Gemini answers and search results" (source: pages/features.md).

---

## Atlas Agent

**What it is:** "the conversational AI SEO agent inside Search Atlas" that runs work end to end, "from strategy to live changes", across on-page, technical, local, content, authority, reporting, and AI search visibility (source: pages/atlas-agent.md).

**Features**

- Plain-language goals or pre-built **Playbooks**; users can create own Playbooks to scale a strategy; Advanced mode uses step-by-step approvals (source: pages/atlas-agent.md, pages/features.md).
- Runs full marketing strategies across SEO, PPC, content, authority, local and AI visibility; "breaks down the goal, runs the workflows, then delivers deployable outputs with approval control" (source: pages/atlas-agent.md).
- Execution surfaces: fixes technical and on-page issues; writes and publishes content at scale; builds authority on its own; wins AI search visibility; answers questions and reports back (source: pages/atlas-agent.md).
- Reports back on performance and triggers new workflows; carries context across requests (source: pages/atlas-agent.md).
- Example workflow: "Fix critical on-page issues" playbook — 18 pages in scope, titles/meta/headings; outputs are per-page actions such as title fixes; "Approve and execute workflows" (source: pages/atlas-agent.md).
- Sample plan vocabulary: 90-day growth plan, gap analysis vs 3 rivals, plan 12 pages, fix 6 weakest pages, weekly Monday report (source: pages/atlas-agent.md).
- Agents are built on Borg / "Search Atlas skills"; "Borg is already connected" to MCP (source: pages/mcp.md, pages/pricing.md).

**Metrics**

- 90-day plan and report cadence; workflow examples reference 18 pages in scope and 18 pages updated in one run (source: pages/atlas-agent.md).
- "Track results" example shows Google clicks over "Last 90 days" (source: pages/atlas-agent.md).
- SearchAtlas claims based on 3,200+ reviews (marketing social proof, not a capability metric) (source: pages/atlas-agent.md).

**Plan limits**

- Atlas Agent + OTTO SEO included on every plan; "Sites powered by OTTO" limits: 1 / 2 / 4 / 10 (source: pages/pricing.md).
- Actions draw on Universal Credits: 50,000 / 120,000 / 400,000 / 1,000,000+ per month (source: pages/pricing.md).

**Data source assumptions**

- Project data, site context, rivals, and "performance signals" loaded per project; Google performance shown as "Clicks from Google" (source: pages/atlas-agent.md). `[inferred]` Integrates with the connected site, GSC/GA4, and rival sites for its gap/plan logic.
- `[inferred]` An LLM orchestrator interprets goals/Playbooks and calls skill tools; page shows a conversational prompt bar ("Hi, Milena. What will we get done today?") (source: pages/atlas-agent.md).
- `[inferred]` Execution is delegated to OTTO SEO / Content Genius / Smart Ads skills, consistent with the six-step loop in pages/features.md.

---

## OTTO SEO (incl. OTTO Pixel + OTTO Implementer)

**What it is:** an autonomous technical/on-page SEO engine that "scans your site and deploys fixes in real time, automating 99% of the manual work across every search" (source: pages/otto-seo.md). "The AI that runs your SEO and fixes what breaks before you notice" (source: pages/features.md).

**Features**

- Finds technical/on-page issues, deploys fixes, checks they held, keeps monitoring; **every change can be rolled back** (source: pages/features.md). Approval mode lets a user sign off before any change goes live (source: pages/otto-pixel.md).
- Fix types stated: title tags, meta descriptions, structured data/schema (FAQ, product), canonical tags, internal links, entity/semantic terms, on-page content, original content publishing, and Google Business Profile management (posts, review replies, Q&A) (source: pages/otto-pixel.md, pages/otto-seo.md).
- Deployment channels: single lightweight JS snippet ("OTTO Pixel") in the header, Cloudflare Worker, native CMS connector; optional WordPress connector plugin (source: pages/otto-seo.md, pages/otto-pixel.md). Works with WordPress, Shopify, Webflow, Cloudflare and custom stacks (source: pages/otto-seo.md).
- Workflow shown: inspect a page, propose a change (e.g. add service area to title/title tag), show "Fixed", and list task progress (source: pages/otto-seo.md).
- OTTO is interconnected with other skills: topical maps/supplemental content, link building, press releases, digital PR, local SEO, content creation/optimization (source: pages/otto-seo.md).
- **OTTO Pixel:** one script that is "the connection", not a tracking/analytics pixel; analytics/ad pixels run separately (source: pages/otto-pixel.md).
- **OTTO Implementer** (paid human service): certified SearchAtlas expert, minimum 5 years hands-on SEO, certified through a year-long program, 3-month minimum, 9 phases, Slack updates, setup/tuning/reporting; kickoff covers OTTO setup and pixel deployment, keyword research, rank tracking, local heatmaps, LLM visibility, GBP optimizations (source: pages/otto-implementer.md).

**Metrics**

- "99% of the manual work" automated (source: pages/otto-seo.md).
- Site health score 0–1,000; re-crawls every 7 days by default; emails team on new issues (source: pages/features.md).
- Study figures: schema fixes drove +150.5% impressions across 39,876 websites; +67 median keywords gained per site after OTTO fixes (source: pages/features.md).
- Case-study claims: rehab facility 1,428 top-3 keywords, organic visitors 27,916 → 105,273 (+277%), keywords 2,967 → 36,550 (source: pages/case-study-rehab-facility.md); used-car dealership: OTTO crawled 221 pages weekly, deployed 2,535 of 3,085 identified fixes, technical score 84/100, keywords with impressions 235 → 3,763 (source: pages/case-study-used-car-dealership-search-ai-visibility.md).
- Nonprofit case: organic visitors 606 → 1,274 (~+111%), organic keywords 102 → 179 (source: pages/case-study-nonprofit-learning.md).

**Plan limits**

- One OTTO project/site on Starter, 2 Growth, 4 Pro, 10 Agency ("Sites powered by OTTO") (source: pages/pricing.md).
- "OTTO + Site Audit crawl capacity": 50,000 / 100,000 / 10,000,000 / 100,000,000 pages (source: pages/pricing.md).
- OTTO changes/execution draw on Universal Credits; rank refreshes 5 UC each (source: pages/pricing.md).

**Data source assumptions**

- `[inferred]` Site crawl via the OTTO Pixel/edge worker/CMS connector; reads live page HTML at the edge and writes changes through the same channel (source: pages/otto-seo.md, pages/otto-pixel.md).
- `[inferred]` Search Atlas crawler + index supply issue detection; connected GSC/GA4 used to prioritize high-value pages (source: pages/features.md, pages/site-auditor.md).
- `[inferred]` "Checks that they held" implies post-deploy recrawl/monitoring (source: pages/features.md).

---

## NEXT

**What it is:** "the new AI assistant that finds why customers can't find you" — a daily, plain-language action list ranked by the customers each fix could bring in (source: pages/next.md).

**Features**

- Daily checks across Google Business Profile, search results, Google Search Console, Analytics, website, and AI answers (ChatGPT, Gemini, Perplexity); shows "the most important fix first" and makes the change once approved (source: pages/next.md).
- Reads "your Google data, which ChatGPT and Claude cannot access" (source: pages/next.md).
- "Approve It" → Atlas Agent executes; "Not now" with a reason suppresses that suggestion going forward (source: pages/next.md).
- Re-checks whether each fix worked **7 to 14 days later**; refreshes the list **every 24 hours** (source: pages/next.md).
- Connects Google once; user chooses which Google, Meta and SearchAtlas data to connect; nothing changes without approval (source: pages/next.md).
- Example fix: Business Profile appears 38×/mo for "emergency plumber" vs 410×/mo for "plumber"; suggests adding the missing service because 2 of 3 competitors list it (source: pages/next.md).
- Included in SearchAtlas from $99/mo; card required for 7-day trial (source: pages/next.md).

**Metrics**

- Daily refresh; 7–14 day verification; ranked by potential customers (source: pages/next.md).

**Plan limits**

- Included from $99/mo (Starter) (source: pages/next.md); usage is part of the plan (no separate NEXT SKU shown) (source: pages/next.md, pages/pricing.md). `[inferred]` Actions consume UC via Atlas Agent/Borg.

**Data source assumptions**

- Google Search Console, Google Analytics, Google Business Profile, site crawl, and AI answers (source: pages/next.md).
- `[inferred]` Meta connection mentioned as optional data source ("Google, Meta, and Search Atlas data you choose") (source: pages/next.md).

---

## LLM Visibility

**What it is:** "enterprise AI search monitoring" that tracks brand citations, Share of Voice, and sentiment polarity in AI engines, plus buyer-prompt ranking (source: pages/llm-visibility.md). Branded "LLM Visibility™"; part of the AI answers route (source: pages/features.md).

**Features**

- Tracks brand mentions, source citations/exact cited URLs, mention order (1st/2nd/last), sentiment polarity and recommendation score, share of voice, competitor visibility (source: pages/llm-visibility.md).
- Engines: "queries the front-end experiences of leading generative search engines, including ChatGPT, Gemini, Perplexity, Microsoft Copilot, and Google AI Mode"; landing page header also names Copilot, Perplexity, Gemini; comparison adds Claude (source: pages/llm-visibility.md).
- Plan matrix: Starter "1 project, 2 providers, 500 credits"; Growth ChatGPT, Gemini, Google AI Mode, DeepSeek with 2 projects / 3,500 credits; Pro adds Copilot, Perplexity, Claude, Muse, Grok (9 platforms) with 4 projects / 20,000 credits; Agency 1,000,000 projects / 50,000 credits (source: pages/pricing.md).
- Query research: "proprietary research framework" organizes topics/queries into normalized clusters; automated informational and buyer prompts (source: pages/llm-visibility.md).
- Per-query exploration filters: date range, topics, visibility scores, funnel stage, citations found, search volume, platforms; includes visibility score rank, share-of-voice rank, sentiment trends by platform, citation sources, competitor comparisons (source: pages/llm-visibility.md).
- **Answer Engine Insights / Prompt Volumes:** groups AI-era prompts by buyer need and funnel stage, maps them to keywords, shows which prompts competitors own (source: pages/features.md).
- **QUEST:** maps questions, sources and publishers behind AI answers across ChatGPT, Claude, Gemini, Perplexity and Google AI Overviews, then turns domains into outreach targets (source: pages/features.md).
- Actionability: when a competitor's visibility score exceeds yours by >25% on a query, it recommends refresh/create/strengthen-entity and can dispatch on-page entity updates, schema improvements and authority signals into OTTO's deployment queue in one click (source: pages/llm-visibility.md).
- Sentiment tags: positive, neutral, negative; early-warning for inaccurate/unfavorable AI answers (source: pages/llm-visibility.md).
- Coworker closes the loop: citation drop surfaced in Slack/Teams/ClickUp with a drafted fix queued for approval (source: pages/llm-visibility.md).

**Metrics**

- Query data and AI responses refreshed **daily** (source: pages/llm-visibility.md).
- AI visibility credits: 500 / 3,500 / 20,000 / 50,000; projects 1 / 2 / 4 / 1,000,000; queries (not listed) / 100 / 100 / 250 (source: pages/pricing.md).
- 25% competitor visibility gap is the trigger threshold (source: pages/llm-visibility.md).

**Data source assumptions**

- `[inferred]` Front-end querying of each engine's consumer experience (the page explicitly says it captures "exactly what end users see") (source: pages/llm-visibility.md).
- `[inferred]` Visibility/share-of-voice scores computed against a tracked prompt set and competitor set; citation sources extracted from answers (source: pages/llm-visibility.md).
- `[inferred]` The 25%-gap heuristic and cluster generation live server-side; prompts/queries come from Search Atlas topic research, not from a customer-supplied list only (source: pages/llm-visibility.md).

---

## Content Genius

**What it is:** "the content-building skill inside Search Atlas" — give it a keyword or URL and it researches the SERP, builds the brief, writes the draft, adds visuals and schema, and gets the page ready to publish (source: pages/content-genius.md).

**Features**

- Live SERP research → topical graph/knowledge graph → outline → draft → visuals/tables/schema (source: pages/content-genius.md).
- **Microagents:** 15+ specialized microagents; sidebar actions to switch POV, add a list, rephrase an intro, improve clarity/UX without prompt loops (source: pages/content-genius.md, pages/features.md).
- **SCHOLAR** grades content across 12 dimensions including factuality, information gain, entity score, query relevance and readability (source: pages/features.md, pages/content-genius.md).
- URL optimization: drop in an underperforming URL; compares to live SERP, finds structural gaps, rewrites around what Google rewards (source: pages/content-genius.md).
- Publishing to a connected CMS; approval steps where the team sets them (source: pages/features.md).
- **Topical Maps** feeds it: one seed keyword → pillar + supporting clusters for a chosen country and language; entity-cluster outlines, schema, FAQs (source: pages/features.md, pages/content-genius.md).

**Metrics**

- "Produces publication-ready articles in under 15 minutes" (source: pages/content-genius.md).
- 15+ microagents; 12 SCHOLAR dimensions (source: pages/content-genius.md, pages/features.md).
- Credit framing examples: 50,000 UC can cover 50 premium AI articles or 100 AI content edits (Starter); Growth 120,000 UC ≈ 100 articles / 400 edits; Pro 400,000 UC ≈ 350 articles / 1,000 edits; Agency 1,000,000+ UC ≈ 900 articles / 2,000 edits (source: pages/pricing.md). These are bundled examples, not stated unit prices.
- **Plan limits:** content, local SEO and authority "Included" on all plans; "Higher execution limits" from Growth (source: pages/pricing.md). Publishing included on all plans (source: pages/pricing.md).

**Data source assumptions**

- Live SERP results and entity graphs (source: pages/content-genius.md).
- `[inferred]` Brand/voice inputs come from Brand Vault and/or project settings; approvals are project-level.
- `[inferred]` LLM calls plus SERP fetching are metered into Universal Credits (source: pages/pricing.md).

---

## Keyword Research tool

**What it is:** keyword discovery, rank tracking and competitor keyword analysis in one workspace (source: pages/keyword-research-tool.md). Headline: "5.2B+ Keywords".

**Features**

- **5.2B keyword database** with search volume, keyword difficulty, CPC, and historical volume (source: pages/keyword-research-tool.md, pages/features.md).
- **Keyword Magic** expands a seed keyword into related terms tagged by intent (source: pages/features.md).
- **AI keyword clustering**; live SERP rank tracking; "Unlock All 1,400+ Keyword Opportunities & Competitor Gaps" (source: pages/keyword-research-tool.md).
- SERP layout/entity features and SERP competitor difficulty (source: pages/keyword-research-tool.md).
- Keyword tracker: saved lists update across desktop, mobile, city, state and country targets; compares rankings against **up to five competitors** side by side; flags shared terms, outranking rivals, visibility gaps (source: pages/keyword-research-tool.md).
- Sends slipping keywords / page-one opportunities into content tasks; research, rank tracking and content share one dataset (source: pages/keyword-research-tool.md).
- 7-day free trial (source: pages/keyword-research-tool.md).

**Metrics**

- 5.2B keywords; 1,400+ keyword opportunities claim; up to 5 competitors; rank refreshes 5 UC each (source: pages/keyword-research-tool.md, pages/pricing.md).
- Tracked keyword limits: 2,000 / 3,500 / 6,000 / 50,000 (source: pages/pricing.md).

**Data source assumptions**

- `[inferred]` SearchAtlas keyword database (5.2B) is proprietary/index-derived; volume/difficulty/CPC/historical volume precomputed.
- `[inferred]` Live SERP snapshots ("Live Search Intelligence Sandbox (ColBERT / MaxSim Enabled)") power difficulty and rank tracking (source: pages/keyword-research-tool.md).
- `[inferred]` Rank tracking is scheduled refreshes; each refresh bills 5 UC regardless of list size (source: pages/pricing.md).

---

## Site Auditor + On-Page Audit

**What it is:** Site Auditor crawls the site, finds technical/content/indexability/performance issues, and links fixes to OTTO (source: pages/site-auditor.md). On-Page Audit scores and fixes content quality against top-ranking pages (source: pages/on-page-audit-tool.md).

**Site Auditor features**

- Scans technical, content, indexability, performance issues; **weekly crawls** and alerts for broken pages, missing tags, redirects, health drops (source: pages/site-auditor.md).
- Groups issues by severity; connects **GSC and GA4** to prioritize high-value landing pages (source: pages/site-auditor.md).
- Checks listed on page: thin pages, duplicate content, oversized DOMs, weak headings, JavaScript issues; missing alt text, heavy images, format problems; broken links, weak internal linking, redirect chains; robots/hreflang/canonicals/titles/meta; social metadata; XML sitemap validity (source: pages/site-auditor.md).
- Issue reports include what broke, why it matters, next steps; mark resolved; recrawl; health score movement; configurable email alerts; multi-site client monitoring (source: pages/site-auditor.md).
- OTTO can auto-deploy many technical fixes; developers get instructions for the rest (source: pages/site-auditor.md).

**On-Page Audit features**

- Proprietary content score; technical score; compares page against top-ranking content for target keywords on content score, technical score, domain rating and linking domains (source: pages/on-page-audit-tool.md).
- Content length comparison vs top-ranking content; focus terms and suggested terms; page structure suggestions; meta/schema checks (source: pages/on-page-audit-tool.md).
- Runs across multiple keywords at once; toggle between audits (source: pages/on-page-audit-tool.md).
- "SEO Content Assistant" hand-off to improve content score (source: pages/on-page-audit-tool.md).

**Metrics**

- Health score 0–1,000; recrawl every 7 days by default (source: pages/features.md).
- Crawl capacity: 50,000 / 100,000 / 10,000,000 / 100,000,000 pages per plan (source: pages/pricing.md).

**Data source assumptions**

- `[inferred]` Own crawler (SearchAtlas crawler/index) plus live SERP top-N results for On-Page comparisons (source: pages/features.md, pages/on-page-audit-tool.md).
- GSC and GA4 are explicitly connected for prioritization (source: pages/site-auditor.md).
- `[inferred]` Domain rating/linking domains come from the backlink index (Link Building/Site Explorer data), not stated as a separate provider.

---

## Report Builder

**What it is:** automated reporting workspace combining SEO, content, local and portfolio data into client-ready dashboards and scheduled reports (source: pages/report-builder.md).

**Features**

- Modules: rank tracking, GA4, GSC, GBP, backlinks, local visibility/heatmaps, content performance (source: pages/report-builder.md).
- Connect GA4, GSC, GBP, heatmaps, backlinks, rank tracking and other data sources; choose URLs, location, date range, comparison period; add recipients, layout and cadence (source: pages/report-builder.md).
- Delivery: dashboards, PDFs, CSV exports, live links; scheduled weekly/monthly/quarterly; report refreshes automatically (source: pages/report-builder.md).
- **Portfolio Summary™:** 0–100 score per account, buckets "Biggest Wins / Stable / At Risk", week-over-week movement, domain cards and missing-data flags (source: pages/report-builder.md, pages/features.md).
- **AI summaries:** review Site Explorer, GSC, GA4, Facebook Ads and Keyword Rank Tracker data and draft an account update (source: pages/report-builder.md).
- White-label: logo, colors, domain on dashboards, reports and client portals across 50+ SEO and LLM capabilities; from Pro (source: pages/features.md, pages/pricing.md).

**Metrics**

- "Pulls 40+ data sources"; reports refresh daily (source: pages/features.md).
- Portfolio score 0–100; white-label across 50+ capabilities (source: pages/features.md).

**Plan limits**

- All plans include core reporting; white-label only Pro/Agency; portfolio operations only Agency; client portals + branded dashboards on Agency (source: pages/pricing.md).

**Data source assumptions**

- GA4, GSC, GBP, Facebook Ads, backlinks, keyword rank tracker, local heatmaps (source: pages/report-builder.md).
- `[inferred]` Stored time series per project, snapshotted daily to support scheduled refresh; OAuth connections per client account.

---

## Smart Ads + Meta Ad Studio

**What it is:** Smart Ads runs Google Ads campaigns through the Google Ads API (source: pages/features.md, pages/smart-ads.md). Meta Ads Studio turns brand assets, competitor ads and a prompt into Facebook/Instagram ads (source: pages/meta-ad-studio.md).

**Smart Ads features**

- Campaign build: ad groups, keywords, match types, ad copy, budgets, negative keywords, retargeting; from a prompt or Playbook (source: pages/smart-ads.md, pages/features.md).
- Runs from connected Google Ads account; Fast mode vs Advanced mode with step-by-step approvals; review structure/keywords/copy before launch (source: pages/smart-ads.md).
- Account health score across campaigns, keywords, creatives and spend, with Atlas Agent applying fixes (source: pages/smart-ads.md).
- Budget shifts to converting campaigns on real conversion data; blocks underperforming search terms; builds retargeting audiences; spend pacing by time of day/location; reports cost, conversions, CPA, ROAS (source: pages/smart-ads.md).
- Scales winning campaigns automatically; imports existing campaigns (source: pages/smart-ads.md).
- "Full from Growth" (source: pages/features.md); Meta + Google Ad Studios "Not included" on Starter, included from Growth (source: pages/pricing.md).

**Meta Ad Studio features**

- **Discover** research layer: browse live competitor ads, follow brands, filter by industry/format, save to swipe file; image ads today, video adaptation listed as roadmap (source: pages/meta-ad-studio.md).
- **BrandVault** fast-fill: business details, logo, colors, photos, product context, voice (source: pages/meta-ad-studio.md).
- **Creative Drive:** store/search/organize/rate/comment on generated, recreated and uploaded ads (source: pages/meta-ad-studio.md).
- **Launchpad:** assembles strategy, targeting, budget guidance, copy and approved creatives into a Meta campaign **paused** for review (source: pages/meta-ad-studio.md).
- Reads existing campaigns, brings in ad accounts, publishes paused until approved (source: pages/meta-ad-studio.md).
- Campaigns "reach Meta paused, and nothing goes live without approval" (source: pages/features.md).

**Metrics**

- Study/claim: OTTO-run Google Ads average CTR 6.8% vs 5.9% Google baseline (source: pages/features.md).
- Case claim: $107 Google Ads spend → $12,901 revenue (120× ROAS) for a first-time advertiser (source: pages/smart-ads.md).
- Plans: Meta + Google Ad Studios from Growth; 2 Ad Studio skus listed (Meta Ads, Google Ads) (source: pages/pricing.md).

**Data source assumptions**

- Google Ads account via API + conversion data; Meta account (existing campaigns, ad accounts), BrandVault assets, and live competitor ad library for Discover (source: pages/smart-ads.md, pages/meta-ad-studio.md).
- `[inferred]` Creative generation is LLM/image-gen driven; approval guardrail is a status flag on the campaign before publish.

---

## GBP Galactic

**What it is:** "the Search Atlas skill that runs Google Business Profiles at any scale" (source: pages/gbp-galactic.md).

**Features**

- Syncs listings; updates business info, hours, categories, attributes; review replies (AI-crafted, editable before publish); auto-generated Q&A answers; posts; schema changes; NAP consistency (source: pages/gbp-galactic.md).
- Connect via SearchAtlas settings "Google Integrations" tab or GBP Galactic tab → pick profiles → Save; then enable automations for updates, replies, Q&A and bulk posts (source: pages/gbp-galactic.md).
- Works with OTTO: "My Tasks" finds missing GBP elements (attributes, logos, booking links, images) and fills gaps; GBP Optimization tab shows updates, replies, citations, posts (source: pages/gbp-galactic.md).
- Interconnected with citation building, local heatmaps, keyword research, real-time SERP previews (source: pages/gbp-galactic.md).
- **Local Heatmaps** (adjacent local skill): Maps rankings by neighborhood, city, ZIP; up to 7 layers or 175 pins per scan; desktop and mobile (source: pages/features.md).
- **Citation Builder:** submits verified NAP to five aggregators including Data Axle and Foursquare, with 12 months of updates; credits from Growth (source: pages/features.md).

**Metrics**

- Profile limits: 3 / 10 / 25 / 100 GBP (source: pages/pricing.md); HDC: 0 / 15 / 30 / 100 (source: pages/pricing.md).
- "Search Atlas powers over 50,000 websites and is trusted by 5,000+ marketers and agencies" (marketing claim) (source: pages/gbp-galactic.md).
- Local heatmap scan: 7 layers / 175 pins; 5 aggregators; 12 months of citation updates (source: pages/features.md).

**Data source assumptions**

- Google Business Profile account connected via Google OAuth; pulls business info, reviews, Q&A, hours, categories (source: pages/gbp-galactic.md).
- `[inferred]` Google Maps/SERP data for heatmaps and rankings; citation aggregator submissions (Data Axle, Foursquare) consume credits.

---

## Website Studio

**What it is:** "the page-building skill inside Search Atlas" — turns a plain-language brief into a complete marketing page (source: pages/website-studio.md).

**Features**

- Builds structure from description: hero, proof, offers, CTAs; reads an existing page/URL to build a ready-to-edit version (source: pages/website-studio.md).
- Page types: SaaS/feature pages, comparison pages, PPC landing pages, local and e-commerce pages, course pages (source: pages/website-studio.md, pages/features.md).
- Built-in SEO: semantic HTML, optimized meta tags, schema markup; conversion sections (source: pages/website-studio.md).
- Forms capture leads and pass structured data into follow-up workflows; add GA4, GTM, Meta Pixel and custom scripts without code changes (source: pages/website-studio.md).
- Publishes static assets on a global CDN; domain connect includes hosting, SSL, delivery; visual editor for fine-tuning (source: pages/website-studio.md).
- White-label website builder for agencies (source: pages/website-studio.md).

**Metrics**

- "90+ Lighthouse scores" built into pages (source: pages/website-studio.md).
- Global CDN static delivery (source: pages/website-studio.md).

**Plan limits**

- Included on all plans; part of "Content, local SEO + authority" (source: pages/pricing.md); explicit Website Studio per-plan limit not listed on pricing (source: pages/pricing.md).

**Data source assumptions**

- `[inferred]` CDN hosting is managed by SearchAtlas; domain DNS/SSL provisioned per page.
- `[inferred]` Campaign brief is LLM-generated; forms store submissions in a lightweight backend; analytics scripts are injected client-side.

---

## MCP (Search Atlas MCP)

**What it is:** an MCP server that lets AI assistants use Search Atlas from Claude, ChatGPT, Cursor or Codex (source: pages/mcp.md).

**Features**

- One-time connection ("add the Search Atlas link once"); supports Claude, ChatGPT, Cursor, Codex; in Borg it is "already connected" (source: pages/mcp.md).
- Skills accessible: run audits, queue OTTO fixes, write content briefs, build reports, answer questions like "why did my traffic drop?" (source: pages/mcp.md).
- Auth: OAuth sign-in with the user's own SearchAtlas account (Claude/ChatGPT: paste link + sign in; Cursor/Codex: one line in a settings file) (source: pages/mcp.md).
- **Reading data uses zero credits**; anything that changes the site asks for confirmation first (source: pages/mcp.md).
- Requires SearchAtlas account: 7-day trial or any paid plan (source: pages/mcp.md).

**Metrics**

- Zero credits for reads; writes require confirmation (source: pages/mcp.md). `[inferred]` write actions consume UC like their in-app equivalents (pricing page says "every action in Search Atlas draws from one shared pool", source: pages/pricing.md).

**Data source assumptions**

- MCP server exposes SearchAtlas account data over OAuth; the specific endpoint/tool list is out of scope here (P0.4 `mcp-notes.md`) (source: pages/mcp.md).

---

## Link Building / Outreach

**What it is:** prospecting + outreach + placement + backlink monitoring, with GEO/AI-visibility filter (source: pages/link-building-outreach-tool.md).

**Features**

- Publisher discovery by keyword, country, Domain Power range, search depth, blacklist, target domains, organic traffic, topical match, spam score, Google News indexing, AI visibility (source: pages/link-building-outreach-tool.md).
- Reads the user's backlink profile and competitor gaps to build a campaign-ready prospect list (source: pages/link-building-outreach-tool.md).
- Outreach: sends pitch sequences from a connected inbox, schedules follow-ups, tracks replies, statuses idle/negotiation/won/lost; campaign settings include sender, pitch, follow-up timing (source: pages/link-building-outreach-tool.md).
- **Link Lab** vetted publisher placements: attach target URL + anchor, confirm HDC cost, track until link is live (source: pages/link-building-outreach-tool.md).
- **Press Release Distribution:** URL + story angle → release, tailored for 9+ channels and 130+ outlets, cost shown before publish; HDC from Growth (source: pages/features.md).
- Backlink monitoring: new/lost links, anchor text, dofollow ratios, spam signals, link velocity, pages gaining authority (source: pages/link-building-outreach-tool.md).
- Prioritizes publishers visible in ChatGPT, Gemini, Google AI Overviews and Common Crawl for GEO lift (source: pages/link-building-outreach-tool.md).
- Link building is included on all plans ("Content, local SEO + authority"); extra volume via HDC (source: pages/pricing.md, pages/link-building-outreach-tool.md).

**Metrics**

- HDC limits 0 / 15 / 30 / 100 per plan; HDC separate at $1/credit (source: pages/pricing.md).
- Press release reach: 9+ channels, 130+ outlets (source: pages/features.md).
- 5 aggregators / 12 months citation updates (Citation Builder, local route) (source: pages/features.md).

**Data source assumptions**

- `[inferred]` Backlink index (new/lost, anchor, dofollow, velocity) is SearchAtlas-owned; Domain Power/traffic/spam scores are vendor metrics.
- `[inferred]` Publisher outreach uses a connected mailbox (SMTP/IMAP/OAuth); reply tracking needs inbox access.
- `[inferred]` Common Crawl, Google News index, and AI-visibility data are blended into publisher scoring.

---

## Also observed (no dedicated page in this batch)

- **Site Explorer, Backlink Analyzer, Topical Maps, Press Releases, Social Media Scheduler, Local SEO & Citations, Portfolio Summary™** appear in nav/feature list (source: pages/features.md, pages/pricing.md).
- **Site Explorer** is referenced as an AI summary data source (source: pages/report-builder.md).
- **QUEST, SCHOLAR, Prompt Volumes, Answer Engine Insights** are named sub-features without standalone fetched pages (source: pages/features.md).
- Comparison page `search-atlas-vs-all-seo-tools.md` is a 30-tool matrix shell (source: pages/search-atlas-vs-all-seo-tools.md).

---

## Implementation notes for the clone (grounded summary)

1. **Credit ledger:** one shared meter (`UC`) across audits, content, keyword tracking, AI visibility, publishing, and Borg runs; default debit rule = 5 UC per rank refresh; HDC is a separate currency (source: pages/pricing.md).
2. **Loop:** Connect → Find → Plan → Execute → Verify → Self-heal, with approvals at Plan/Execute and Coworker notifications at Verify/Self-heal (source: pages/features.md).
3. **Two-tier agent model:** Atlas Agent (planning + orchestration, Playbooks) over OTTO (fixes), Content Genius (content), Smart Ads/Meta (ads), GBP Galactic (local), LLM Visibility (AI answers) (source: pages/features.md, pages/atlas-agent.md).
4. **Everything is read-mostly until approved:** OTTO approval mode + rollback, NEXT approve/decline, Meta campaigns paused, MCP reads free/writes confirmed (source: pages/otto-pixel.md, pages/next.md, pages/meta-ad-studio.md, pages/mcp.md).
5. **Engine coverage grows by plan:** base engines ChatGPT, Gemini, Google AI Mode, DeepSeek; Pro adds Copilot, Perplexity, Claude, Muse, Grok to 9 total (source: pages/pricing.md).
