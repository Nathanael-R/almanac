---
title: Vector indexes and databases
part: Retrieval
minutes: 16
summary: How approximate search works, what the settings trade, and when Postgres is enough.
book: 6:257-268
terms: vector search nearest neighbor index HNSW IVF vector database
---
## Exact search first

Comparing the query with every vector is exact and simple. For tens of thousands of vectors it takes milliseconds.

```note contexttrace You have no index, and that is fine
`retrieve_chunks` orders by `cosine_distance` with no vector index, so Postgres scans every row. With a handful of chunks that is the right choice: exact and instant. Measure again at around 100,000 chunks.
```

## Approximate search

| Index | Idea | Trade |
|---|---|---|
| HNSW | A layered graph. Hop towards closer neighbours | Fast, high recall, more memory, slow to build |
| IVF | Group vectors into clusters, search the nearest few | Smaller and quicker to build, needs data first, drifts |
| Quantized | Compress vectors, rescore the best with full ones | Much less memory, a little accuracy |

They are approximate: sometimes the true nearest vector is missed. **Recall@k against exact search** tells you how often.

```python run Clusters, and the match they miss
import math, random
random.seed(4)
pts = [(random.random(), random.random()) for _ in range(2000)]
centres = random.sample(pts, 20)
near = lambda p, group: min(range(len(group)), key=lambda i: math.dist(p, group[i]))
cells = {i: [] for i in range(20)}
for p in pts:
    cells[near(p, centres)].append(p)

def ivf(q, probes):
    order = sorted(range(20), key=lambda i: math.dist(q, centres[i]))[:probes]
    pool = [p for i in order for p in cells[i]]
    return min(pool, key=lambda p: math.dist(q, p)), len(pool)

queries = [(random.random(), random.random()) for _ in range(200)]
for probes in (1, 2, 4):
    hits = sum(ivf(q, probes)[0] == min(pts, key=lambda p: math.dist(q, p)) for q in queries)
    work = sum(ivf(q, probes)[1] for q in queries) / 200
    print(f"search {probes} of 20 clusters: found the true nearest {hits / 2:.0f}% of the time, checking {work:.0f} of 2000")
```

## In Postgres

```sql pgvector with an HNSW index
CREATE INDEX CONCURRENTLY chunks_embedding_idx
  ON document_chunks USING hnsw (embedding vector_cosine_ops);

SET hnsw.ef_search = 100;          -- higher: better recall, slower

EXPLAIN ANALYZE
SELECT id, content FROM document_chunks
ORDER BY embedding <=> $1          -- must match the index operator
LIMIT 10;
```

If you order by a different operator from the one the index was built for, Postgres ignores the index without telling you. Read the plan.

## Filters are the hard part

"Nearest chunks that this user may read" sounds simple. If the index finds 40 neighbours first and the filter then removes 39, you get one result. Options: filter inside the index, partition by tenant, use iterative scans, or fetch more and filter. Test with your most restrictive user, not with an admin.

## Do you need a separate vector database?

Stay with Postgres while your vectors fit comfortably on one machine and you value joins, transactions and one backup. Consider a dedicated system for very large collections, heavy filtered search at high traffic, or built-in hybrid search and sharding. Moving has a cost: two stores that must agree, and a synchronisation job that will fail one night.

## HNSW, with your hands

Imagine finding a house in a foreign country. First a motorway map: few places, long jumps. Then regional roads, then streets. HNSW builds that as layers of a graph. A search starts at the top, moves to whichever neighbour is closest to the goal until none is closer, goes down a layer and repeats.

```python run Greedy search on a neighbour graph
import numpy as np
rng = np.random.default_rng(1)
pts = rng.random((3000, 8))
d = ((pts[:, None, :4] - pts[None, :, :4]) ** 2).sum(-1) + ((pts[:, None, 4:] - pts[None, :, 4:]) ** 2).sum(-1)
near = np.argsort(d, axis=1)[:, 1:11]                                  # 10 true neighbours each
links = np.hstack([near, rng.integers(0, 3000, (3000, 4))])            # plus a few long jumps

def search(q, ef):
    """Keep the best `ef` seen so far. Stop when nothing unexplored could improve them."""
    dist = lambda i: float(((pts[i] - q) ** 2).sum())
    best, seen, todo = [(dist(0), 0)], {0}, [(dist(0), 0)]
    while todo:
        todo.sort(); dc, c = todo.pop(0)
        if len(best) >= ef and dc > best[-1][0]: break
        for n in links[c]:
            if n not in seen:
                seen.add(n); item = (dist(n), int(n)); todo.append(item)
                best = sorted(best + [item])[:ef]
    return best[0][1], len(seen)

queries = rng.random((60, 8))
for ef in (1, 5, 20, 60):
    r = [search(q, ef) for q in queries]
    right = np.mean([a == int(((pts - q) ** 2).sum(1).argmin()) for (a, _), q in zip(r, queries)])
    print(f"ef {ef:2d}: right {right:4.0%}, looked at {np.mean([s for _, s in r]):.0f} of 3000")
```

You now understand the three settings people quote: `M` (links per point: memory and recall), `ef_construction` (care while building) and `ef_search` (care while searching). Only the last can be changed per query.

## Sizing before you buy

```python run Will it fit in memory?
def index_gb(n, dims, bytes_per=4, m=16):
    return n * (dims * bytes_per + m * 2 * 4 * 1.1) / 1e9      # vectors + graph links, roughly
for n in (100_000, 1_000_000, 20_000_000):
    print(f"{n:>11,} x 1536 float32: {index_gb(n, 1536):7.1f} GB   float16: {index_gb(n, 1536, 2):7.1f} GB")
```

HNSW is fast when it fits in memory, and very slow when it does not. If an index is larger than the memory Postgres can use for caching, speed falls off a cliff on the day you cross that line. Watch the ratio.

## Filters: four strategies

| Strategy | How | Fits |
|---|---|---|
| Filter first, then exact | Normal index finds the rows, compare all of them | The filter leaves few (say under 50,000) |
| Search first, then filter | Fetch 10 × k, drop the forbidden ones | The filter removes little |
| Iterative scan | Keep searching until k rows pass | General use. pgvector 0.8 and later: `hnsw.iterative_scan` |
| Partition | One index per tenant or group | Few large tenants |

A good planner chooses for you. Check with `EXPLAIN ANALYZE` for a user who can see 10 documents, and for one who can see all.

## Living with an index

- **Load first, index afterwards.** Building on a full table is much quicker than inserting into an existing index.
- **Give the build enough memory** (`maintenance_work_mem`), or it takes hours instead of minutes.
- **Deletes leave holes.** After many, recall and speed suffer. Vacuum, and rebuild now and then with `REINDEX CONCURRENTLY`.
- **Watch recall, not only speed.** Once a day, run 100 stored questions both exactly and through the index and compare. Speed problems are reported by users. Recall problems are not reported by anyone.
- **Back up the text**, not only vectors. Vectors can be made again.

## If you do choose a separate system

Decide on: filters during the search, hybrid search, isolation of tenants, how deletes work and how quickly they take effect, backups and restore, what it costs when idle, and how you get your data *out*. Then plan the synchronisation: write to Postgres first, send changes through a queue, and compare counts and hashes every night. The database stays the truth.

```quiz
Q: Search gets fast after adding HNSW, but some answers get worse. Why?
+ The index is approximate and misses some neighbours
- Embeddings changed
- Cosine distance is less accurate
> Compare with exact search on a sample, then raise `ef_search` until recall is acceptable.

Q: An admin gets great results and a restricted user gets one or none. What is happening?
- Their query is poor
+ The permission filter runs after the nearest neighbours were chosen
- Their embeddings are older
> The top matches were removed by the filter. Filter during the search or partition the data.

Q: Vector search was fast for months and suddenly became 50 times slower, with no code change. What do you suspect first?
+ The index no longer fits in memory
- The embedding provider changed
- Too many users have logged in
> HNSW jumps around at random. From disk, every jump is slow. Compare the index size with the available cache.

Q: Which problem will users never report by themselves?
- Slow search
+ A slow fall in recall
- Error pages
> People do not know what they were not shown. Compare with exact search on a schedule.
```
