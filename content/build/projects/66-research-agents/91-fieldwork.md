---
title: One researcher, with a budget
stage: The working program
file: fieldwork.py
gives: A worker that reads real pages and brings back claims with their source
prod: Reports on multi-agent research say that using more tokens explains most of the better results, and most of the bill. Give each worker a hard limit, or one of them can spend the budget of ten.
deep: orchestration | agent-loop
---
A researcher gets a brief and a budget of **page openings**. It searches, opens pages, and writes down claims, each with the page it was read on. Search results alone do not count: an address in a list is not something you have read.

Pages fail all the time. A dead link costs one opening and nothing more.

```build
=== task
`investigate(task, search, open_page, budget, bad)` returns `{"task", "claims", "opened", "cost", "gaps"}`. Go through `search(task)`. Skip addresses whose site is in `bad`. Stop at `budget` openings. `opened` maps each URL to its text. One claim per sentence. A page that fails lands in `gaps`, and so does "nothing found" if there is no claim at all.
=== starter
import re
from urllib.parse import urlparse

def investigate(task: str, search, open_page, budget: int = 5, bad: set[str] = frozenset()) -> dict:
    claims, opened, gaps, cost = [], {}, [], 0
    for url in search(task):
        if url in bad:
            continue
        if cost >= budget:
            break
        try:
            text = open_page(url)
        except Exception as e:
            gaps.append(f"{task}: {e}")
            continue
        opened[url] = text
        claims += [{"claim": s, "url": url} for s in re.split(r"(?<=[.!?])\s+", text.strip()) if s]
    if not claims:
        gaps.append(f"{task}: nothing found")
    return {"task": task, "claims": claims, "opened": opened, "cost": cost, "gaps": gaps}
=== lines
try: :: Failed pages are free, so a list of dead links keeps it busy for ever.
if url in bad: :: Compares the whole address with the name of a site, so it never matches.
=== check
Claims come with a source :: all(c["url"] in _go("size")["opened"] for c in _go("size")["claims"]) and len(_go("size")["claims"]) >= 2
Stays within the budget :: _go("size", 1)["cost"] == 1 and len(_go("size", 1)["opened"]) == 1
Avoids sites you do not trust :: not any("blog" in c["url"] for c in _go("size")["claims"])
A dead page costs one, and is reported :: _go("unicorns")["cost"] == 1 and len(_go("unicorns")["gaps"]) == 2
Two sentences are two claims :: len(investigate("t", lambda t: ["https://x.org"], lambda u: "One is here. Two is here.", 3)["claims"]) == 2
=== helpers
from web import open_page, search
def _go(t, budget=5): return investigate(t, search, open_page, budget, {"blog.example"})
=== hint
`re.split(r"(?<=[.!?])\s+", text)` cuts a page into sentences.
=== solution
import re
from urllib.parse import urlparse

def investigate(task: str, search, open_page, budget: int = 5, bad: set[str] = frozenset()) -> dict:
    claims, opened, gaps, cost = [], {}, [], 0
    for url in search(task):
        if urlparse(url).hostname in bad:
            continue
        if cost >= budget:
            break
        cost += 1
        try:
            text = open_page(url)
        except Exception as e:
            gaps.append(f"{task}: {e}")
            continue
        opened[url] = text
        claims += [{"claim": s, "url": url} for s in re.split(r"(?<=[.!?])\s+", text.strip()) if s]
    if not claims:
        gaps.append(f"{task}: nothing found")
    return {"task": task, "claims": claims, "opened": opened, "cost": cost, "gaps": gaps}
```
