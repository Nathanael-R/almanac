---
title: One researcher with a budget
stage: The working program
file: fieldwork.py
gives: A worker that reads real pages and brings back claims with their source
prod: Reports on multi-agent research say that using more tokens explains most of the better results, and most of the bill. Give each worker a hard limit, or one of them can spend the budget of ten.
deep: orchestration | agent-loop
---
A researcher gets a task and a budget. The budget is counted in **pages opened**, because reading is the expensive part. It searches, opens pages, and writes down what they say, always with the address.

Look at the tools first:

```python
from web import open_page, search

for url in search("size"):
    print(url)
print(open_page("https://a.org/size"))
try:
    open_page(search("unicorns")[0])
except ConnectionError as e:
    print("failed:", e)
```

```output
https://a.org/size
https://b.com/size
https://blog.example/hot
The market was worth 4 billion dollars in 2025.
failed: https://gone.example/404 does not answer
```

The search returns only addresses. An address in a list is not something that you have read. Only what was opened counts as a source.

## Not every site is worth reading

One of the pages is a blog that promises "100 billion soon". You keep a list of sites that you do not trust. An address contains more than the name of the site, so take it apart first:

```python
from urllib.parse import urlparse

url = "https://blog.example/hot"
print(url in {"blog.example"}, urlparse(url).hostname in {"blog.example"})
```

```output
False True
```

The first comparison looks at the whole address, so it never matches. It is a mistake that you do not notice, because no error appears.

## Pages fail

Dead links are normal. Such a page brings nothing, but it did cost an attempt. If failed pages were free, a list of a thousand dead links would keep the worker busy for ever.

```predict
Q: A worker finds nothing at all about its task. What should it return?
- An empty list, and that is all >> Then in the report, this part is simply missing. The reader thinks that there was nothing important to say.
+ An empty list, and a note that nothing was found >> "We found nothing about the rules" is valuable information. Such notes are called gaps here.
- A guess, marked as uncertain >> Such marks are lost on the way to the report.
```

```build
=== task
Two mistakes are in `investigate`:

1. The check for sites you do not trust compares the whole address. Use the `hostname`.
2. Opening a page costs nothing. Count it **before** you try, so that failures count too.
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

## What you have now

A worker that reads real pages, stays within its budget, and says what it did not find. It returns the opened pages as well, and you know what for: `merge_claims` checks the sources against them.

One is ready. Now for the team.
