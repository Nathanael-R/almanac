---
title: Filtered search: before or after?
stage: The parts that do the work
file: filtering.py
gives: Filtered search that does not come back empty
prod: If search works for your big customers but comes back empty for small ones, this is usually the reason. The filter ran after the search and removed everything. Newer versions of pgvector have `hnsw.iterative_scan`, which keeps looking until it has enough.
deep: vector-databases#Filters are the hard part | vector-databases#Filters: four strategies
---
A company with 60 documents uses your search, next to one with 2,900. Naturally, each may find only its own documents. So the search gets a **filter**. There are two obvious ways to add one, and each of them fails in one situation.

## Filter after the search

Search the ten best, and remove what is not allowed. That is easy to add to any index. But if only 2% of the documents belong to this customer, there may be none among the ten best:

```python
from flat import search_flat
from points import OWNER, QUERIES, VECTORS

best = search_flat(VECTORS, QUERIES[0], 10)
print([OWNER[i] for i, _ in best].count("acme"), "of the best 10 belong to acme")
best = search_flat(VECTORS, QUERIES[0], 500)
print([OWNER[i] for i, _ in best].count("acme"), "of the best 500 belong to acme")
print(OWNER.count("acme"), "belong to acme in all")
```

```output
0 of the best 10 belong to acme
12 of the best 500 belong to acme
60 belong to acme in all
```

The customer sees an empty page although they have fitting documents. Fetching more helps, which is called **oversampling**. But you never know how many are enough.

## Filter before the search

Collect the allowed positions first, and compare only those, one by one. The result is always complete and exact. For 60 documents that takes no time at all. For a customer who owns 90% of a huge table, it means comparing nearly everything.

As in the last lesson but one, you are searching a shorter list, so translate the positions back:

```python
allowed = [i for i in range(10) if i % 4 == 0]
print(allowed, "-> position 2 of this list is number", allowed[2])
```

```output
[0, 4, 8] -> position 2 of this list is number 8
```

## So choose

Few allowed documents: filter **before**. Many: filter **after**, because then the best ten contain enough allowed ones anyway. Real databases have a **query planner** that decides this. Yours is a single `if`.

```predict
Q: Large customers are happy with the search. Small ones report that it often finds nothing. Where do you look first?
- At the embedding model >> It treats all customers alike.
+ At the order of search and filter >> The filter probably runs after the search and removes everything. That hits those who own few documents.
- At the documents of the small customers >> They are there. They only never make it into the best ten.
```

```build
=== task
1. `filter_after`: fetch `k * more` results, remove what is not allowed, and return at most `k`.
2. `filter_before`: collect the allowed positions, search only those, and translate back.
3. `choose`: return `"before"` if at most `limit` vectors are allowed, otherwise `"after"`.

`allowed(i)` says whether position `i` may be shown.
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

## What you have now

A filter that works for small and large customers. Keep in mind that this is about more than comfort. A filter that is forgotten somewhere shows one customer the documents of another.

So far your vectors never change. Real documents do.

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
