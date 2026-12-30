#!/usr/bin/env python3
"""Passive fetch of public SearchAtlas marketing pages (robots.txt: Allow /)."""
import time

import httpx, re
from pathlib import Path

PAGES = [
    "mcp/", "atlas-agent/", "otto-seo/", "otto-implementer/", "otto-pixel/",
    "next/", "llm-visibility/", "content-genius/", "keyword-research-tool/",
    "site-auditor/", "on-page-audit-tool/", "report-builder/", "website-studio/",
    "gbp-galactic/", "smart-ads/", "meta-ad-studio/", "features/", "pricing/",
    "link-building-outreach-tool/", "search-atlas-vs-all-seo-tools/",
    "case-study/rehab-facility/", "case-study/nonprofit-learning/",
    "case-study/used-car-dealership-search-ai-visibility/",
]
BASE = "https://searchatlas.com/"
OUT = Path("docs/searchatlas/pages")

def clean(html: str) -> str:
    html = re.sub(r"<(script|style)[^>]*>.*?</\1>", " ", html, flags=re.S | re.I)
    text = re.sub(r"<[^>]+>", "\n", html)
    return re.sub(r"\n{2,}", "\n", text)

def main() -> None:
    OUT.mkdir(parents=True, exist_ok=True)
    with httpx.Client(
        headers={"User-Agent": "Mozilla/5.0 (X11; Linux x86_64)"},
        timeout=20, follow_redirects=True,
    ) as c:
        for slug in PAGES:
            url = BASE + slug
            r = c.get(url)
            name = slug.strip("/").replace("/", "-") or "home"
            (OUT / f"{name}.md").write_text(f"# {url}\n\n{clean(r.text)}", encoding="utf-8")
            print(r.status_code, url, "->", f"{name}.md")
            time.sleep(1)

if __name__ == "__main__":
    main()
