---
title: Only my documents, please
stage: The parts that do the work
file: filtering.py
gives: Filtered search that does not come back empty
prod: That classic bug ("search works great for big customers and comes back empty for small ones") is post-filtering without enough candidates. Modern engines tackle it with iterative index scans (like pgvector's `hnsw.iterative_scan`) or filter-aware indexes.
deep: vector-databases#Filters are the hard part | vector-databases#Filters: four strategies
---
In real applications, almost nobody searches the entire database unfiltered. Users ask for *their own company's* contracts, written *this year*, in *English*. Mixing metadata filters with vector similarity is surprisingly awkward because the two simple approaches fail at opposite ends of the scale.

If you **filter after** grabbing the global top 10 vectors, a small customer who owns only 2% of the documents may have zero items in that top 10, so their search comes back empty even when they have plenty of relevant files. If you **filter before** searching, you get exact results, yet for a huge customer owning 90% of the table you end up brute-forcing almost everything. Real databases choose between both strategies based on how many rows pass the filter.

```build
=== task
`filter_after` searches `k * more` results, then filters. `filter_before` finds the allowed positions first and compares only those. `choose` returns `"before"` when at most `limit` vectors are allowed, else `"after"`.
=== starter
from flat import search_flat

def filter_after(vectors, allowed, query, k: int, more: int = 1) -> list[int]:
    return [i for i, _ in search_flat(vectors, query, k) if allowed(i)]

def filter_before(vectors, allowed, query, k: int) -> list[int]:
    return []

def choose(count_allowed: int, limit: int = 1000) -> str:
    return "after"
=== lines
search_flat(vectors, query, k) if allowed(i) :: Fetching more (`k * more`) is called **oversampling**. It helps, and it cannot promise anything: the first allowed document may be at place 400. Cut to `k` at the end.
return [] :: Exact and always complete. Comparing a thousand vectors takes about a millisecond, so for a small customer this is both the fastest and the best.
return "after" :: Real databases have a **query planner** that makes this decision from statistics. Yours has one `if`.
=== check
After can come back empty :: filter_after(_vs(), lambda i: i == 9, [1, 0], 3) == []
More candidates help :: filter_after(_vs(), lambda i: i == 9, [1, 0], 3, more=4) == [9]
After never returns too many :: len(filter_after(_vs(), lambda i: True, [1, 0], 2, more=3)) == 2
Before always finds it :: filter_before(_vs(), lambda i: i >= 8, [1, 0], 3) == [8, 9]
Chooses by size :: (choose(50), choose(100_000)) == ("before", "after")
=== helpers
def _vs(): return [[1 - i / 20, i / 20] for i in range(10)]
=== hint
`inside = [i for i in range(len(vectors)) if allowed(i)]`, search those, and translate the positions back.
=== solution
from flat import search_flat

def filter_after(vectors, allowed, query, k: int, more: int = 1) -> list[int]:
    return [i for i, _ in search_flat(vectors, query, k * more) if allowed(i)][:k]

def filter_before(vectors, allowed, query, k: int) -> list[int]:
    inside = [i for i in range(len(vectors)) if allowed(i)]
    return [inside[i] for i, _ in search_flat([vectors[i] for i in inside], query, k)]

def choose(count_allowed: int, limit: int = 1000) -> str:
    return "before" if count_allowed <= limit else "after"
```

```play The small customer
look :: A customer with few documents is the hard case. How much must you fetch to fill their page?
pick more = 1:Just the top 10, 5:5 times as many, 20:20 times, 50:50 times :: Fetch, then filter
===
from filtering import filter_after, filter_before
from points import VECTORS, QUERIES, OWNER
import view
mine = lambda i: OWNER[i] == "acme"
a = [len(filter_after(VECTORS, mine, q, 10, more)) for q in QUERIES[:10]]
view.bars([(f"Question {i + 1}", n, f"{n} of 10", "good" if n == 10 else "bad") for i, n in enumerate(a)], "Results for Acme, who owns 2% of the documents (filter after)", top=10)
view.say(f"Filter before: {len(filter_before(VECTORS, mine, QUERIES[0], 10))} of 10, every time.")
```
