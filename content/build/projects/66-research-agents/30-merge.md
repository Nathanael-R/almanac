---
title: Trust no source you did not open
stage: The parts that do the work
file: sources.py
gives: A report where every number has a real origin
prod: Invented links look perfect: right domain, right style, page not found. Checking them against the pages **actually fetched** costs nothing. A list of links written by the model proves nothing.
deep: rag#Checking that a citation supports the claim | rag#Check the citations
---
Workers bring back claims with links. Two say the same thing. One cites a page that nobody opened. The merger removes duplicates, throws out invented sources and numbers the rest.

```build
=== task
`claims` are `{"claim", "url"}`, `opened` maps URLs to page text. Drop claims whose URL was not opened. Claims that are equal apart from case and final full stops become one line with both sources. Return `lines` (`claim [1][2]`), `sources` in order of first use, and `dropped`.
=== starter
def merge_claims(claims: list[dict], opened: dict[str, str]) -> dict:
    lines = [f"{c['claim']} [{i + 1}]" for i, c in enumerate(claims)]
    return {"lines": lines, "sources": [c["url"] for c in claims], "dropped": []}
=== lines
[{i + 1}] :: Five claims, five numbers, even if three come from the same page. Number the **sources**, not the claims.
"dropped": [] :: Never remove silently. If a third of the claims disappear, the workers have a problem and you want to see it.
=== check
One line for the same claim :: len(_r()["lines"]) == 3
With both sources :: _r()["lines"][0].endswith("[1][2]")
Sources only once, in order :: _r()["sources"] == ["https://a.org/size", "https://b.com/size", "https://a.org/players", "https://c.net/rules"]
Invented links go :: [c["url"] for c in _r()["dropped"]] == ["https://made-up.example/x"]
=== helpers
from library import FOUND, PAGES
def _r(): return merge_claims(FOUND, PAGES)
=== hint
First pass: `groups = {}` from the cleaned claim to `(first wording, [urls])`. Second pass: number the URLs as you write the lines. Clean with `claim.lower().rstrip(". ")`.
=== solution
def merge_claims(claims: list[dict], opened: dict[str, str]) -> dict:
    groups, dropped = {}, []
    for c in claims:
        if c["url"] not in opened:
            dropped.append(c)
            continue
        wording, urls = groups.setdefault(c["claim"].lower().rstrip(". "), (c["claim"], []))
        if c["url"] not in urls:
            urls.append(c["url"])
    sources, lines = [], []
    for wording, urls in groups.values():
        for u in urls:
            if u not in sources:
                sources.append(u)
        lines.append(wording + " " + "".join(f"[{sources.index(u) + 1}]" for u in urls))
    return {"lines": lines, "sources": sources, "dropped": dropped}
```

Look closely at the example: page b says **6** billion, not 4. The link is real and still does not support the claim. The next level is to check each claim against the page's text, with a [[llm-judge|judge]].
