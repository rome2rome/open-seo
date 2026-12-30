#!/usr/bin/env python3
"""Passive route/label extraction from PUBLIC dashboard chunks (no auth attempts)."""
import time

import httpx, re

DASH_PAGES = ["https://dashboard.searchatlas.com/", "https://dashboard.searchatlas.com/register/"]
ROUTE_RE = re.compile(
    r'["\']/(?:p|projects|keywords|audits?|visibility|ai|reports?|content|settings|agent)[a-zA-Z0-9/_.-]*["\']'
)
LABEL_RE = re.compile(
    r'"((?:Tracked Keywords|Site Audit|AI Visibility|LLM Visibility|Content|Reports?|Rank Track\w*|Projects?|Settings|Agent)[^"]{0,40})"'
)

def main() -> None:
    routes, labels = set(), set()
    with httpx.Client(headers={"User-Agent": "Mozilla/5.0 (X11; Linux x86_64)"},
                      timeout=25, follow_redirects=True) as c:
        chunk_srcs: set[str] = set()
        for page in DASH_PAGES:
            html = c.get(page).text
            chunk_srcs |= set(re.findall(r'<script[^>]+src="([^"]+)"', html))
        print(f"{len(chunk_srcs)} public chunks")
        for s in sorted(chunk_srcs):
            js = c.get(s).text
            routes |= {r.strip("\"'") for r in ROUTE_RE.findall(js)}
            labels |= set(LABEL_RE.findall(js))
            time.sleep(1)
    for r in sorted(routes):
        print("ROUTE", r)
    for l in sorted(labels):
        print("LABEL", l)

if __name__ == "__main__":
    main()
