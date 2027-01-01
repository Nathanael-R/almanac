---
title: Merge the findings, drop invented sources
stage: The parts that do the work
file: sources.py
gives: A report where every number has a real origin
prod: A made-up link can look perfect until you click it. Compare every link with the pages you **actually fetched**, which costs nothing. The model's own list of sources doesn't prove it read them.
deep: rag#Checking that a citation supports the claim | rag#Check the citations
---
The workers have brought back claims, each with a link. Three things are striking when you look at them:

```python
from library import FOUND, PAGES

for f in FOUND:
    print("page exists" if f["url"] in PAGES else "NOBODY OPENED", "|", f["claim"][:48], "|", f["url"])
```

```output
page exists | The market was worth 4 billion dollars in 2025. | https://a.org/size
page exists | Three firms share 70 percent of sales. | https://a.org/players
page exists | New rules start in August 2027. | https://c.net/rules
page exists | the market was worth 4 billion dollars in 2025 | https://b.com/size
NOBODY OPENED | It will be 100 billion. | https://made-up.example/x
```

- Two of them say the same, only written differently.
- One refers to a page that nobody has opened.
- A real link does not yet mean that the claim is correct. That comes in the next lesson.

## Compare with what was opened

A model writes links in the same way as it writes everything else: they sound right. The link `https://made-up.example/x` looks as good as the others. So do not ask the model whether it has read the page. Your program knows, because it opened the pages itself.

What you remove, you should note. If a third of all claims disappears, something is wrong with a worker, and you want to notice that.

## Group the same claims

Compare a simplified version: in lower case, and without the full stop. `setdefault` returns the entry for a key, and creates it first if necessary:

```python
groups = {}
for claim, url in [("It is 4 billion.", "a.org"), ("it is 4 billion", "b.com")]:
    wording, urls = groups.setdefault(claim.lower().rstrip(". "), (claim, []))
    urls.append(url)
print(groups)
```

```output
{'it is 4 billion': ('It is 4 billion.', ['a.org', 'b.com'])}
```

The first wording remains, and both sources stand behind it. One claim with two independent sources is worth more than two claims with one each.

## Number the sources, not the claims

A source that supports three claims should have one number, and not three. So give out numbers when a source appears for the first time.

```predict
Q: Ten claims come from ten different pages, but nine of these pages copied the tenth. How many independent sources do you have?
- Ten >> Ten addresses. But how many people have found it out?
+ One >> This is common on the internet, and your program does not notice it. Keep it in mind when a number appears "everywhere".
- Nine >> The nine copied from the one.
```

```build
=== task
`merge_claims(claims, opened)` returns `{"lines", "sources", "dropped"}`:

1. Put claims whose URL is not in `opened` into `dropped`.
2. Join claims that are the same apart from capitals and the full stop at the end. Keep the first wording, and all their URLs.
3. `sources` contains each URL once, in the order of its first use. Each line ends with the numbers of its sources, such as `[1][2]`.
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

## What you have now

A list of findings in which every source exists. But look closely: page b.com says **6** billion, and not 4. The link is real, and the claim is still wrong.
