---
title: Vector indexes and databases
part: Retrieval
minutes: 13
summary: How approximate search works, what the settings trade, and when Postgres is enough.
book: 6:257-268
terms: vector search nearest neighbor index HNSW IVF vector database
---
You have [chunks](#/c/chunking), and each has a vector. To search, you compare the question with every vector and take the nearest. For ten thousand that is a matter of milliseconds. For fifty million it is not. Then you need an **index**, which finds the nearest without looking at all of them, and which sometimes misses one. This chapter is about that bargain.

After this chapter you can:

- say whether you need an index at all
- explain how the two common kinds work, and what their settings do
- calculate how much memory an index takes
- search with a filter, without empty results for small customers

You need vectors and distances. The programs simulate an index in a few lines, so you can see it miss.

## Exact search first

When teams start building semantic search, they often rush to stand up a dedicated vector database or tune an approximate index before they even have ten thousand documents. Slow down: brute-force **exact search** (comparing the query vector against every single stored vector) is dead simple, requires zero tuning, and guarantees 100% recall. On modern hardware, scanning tens of thousands of vectors takes just a few milliseconds.

```note contexttrace Start without an ANN index until the numbers ask for one
In **ContextTrace**, an **Image search** catalogue, or a **Recommender** prototype, starting with a plain exact scan (ordering by `cosine_distance` in Postgres or dot-product scoring in a small **Vector database**) is usually the right first move. Up to tens of thousands of vectors, exact search gives 100% recall, zero index RAM overhead, and millisecond latency. Benchmark an HNSW or IVF index once your table climbs toward 100,000 vectors, or when `EXPLAIN ANALYZE` shows sequential scans eating into your latency budget.
```

## Approximate search

Once your collection climbs into the hundreds of thousands or millions of vectors, comparing every query against every row burns too much CPU and latency. That is where **approximate nearest neighbour (ANN)** indexes come in: they organise vectors into smart structures so a query only has to inspect a small fraction of the table.

| Index | Idea | Trade |
|---|---|---|
| HNSW | A layered graph. Hop towards closer neighbours | Fast, high recall, more memory, slow to build |
| IVF | Group vectors into clusters, search the nearest few | Smaller and quicker to build, needs data first, drifts |
| Quantized | Compress vectors, rescore the best with full ones | Much less memory, a little accuracy |

The catch is right there in the word *approximate*: because the index skips most of the dataset, it will occasionally miss the true nearest neighbour. You measure how well it holds up using **Recall@k against exact search**, the percentage of true exact top-k results that the index still finds. The program below shows the second row of the table, IVF, with 2,000 points on a flat map and 20 clusters. For each question it searches only the nearest cluster, then two, then four. How often will it miss the true nearest point if it looks at one cluster only?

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

With one cluster it looks at 119 of 2,000 points and is right 97% of the time. The missing 3% are points just across the border: the nearest neighbour lives in the next cluster. With two clusters nothing is missed here. Do not expect real vectors to be so kind. This map has two dimensions, and with a thousand there are borders everywhere, so you need to search many more clusters.

## HNSW, with your hands

The first row of the table is the one you will meet most often, so it is worth a closer look.

HNSW (Hierarchical Navigable Small World) sounds intimidating until you picture finding a house in an unfamiliar country. You do not start by checking every street corner from the border: you open a motorway map with a handful of hubs and take huge jumps towards the right city, switch to regional roads to reach the right neighbourhood, and finally walk local streets to the exact door.

HNSW builds that exact multi-layer road network over your vectors. Search starts at the sparse top layer, greedily hops to whichever connected neighbour lies closest to the query until no neighbour is closer, drops down a layer, and repeats until it settles at the dense bottom layer. Run the small neighbour-graph search below and watch how widening the candidate list (`ef`) lifts recall while visiting only a slice of all 3,000 points:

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

With that intuition in place, the three classic HNSW parameters stop feeling like arcane magic: `M` is how many links each node stores (higher means richer paths and better recall, at the cost of RAM), `ef_construction` is how carefully the graph is wired during build (higher gives a better graph, slower build), and `ef_search` is how wide a shortlist you explore at query time. Crucially, only `ef_search` can be tuned dynamically per query without rebuilding the index.

## Sizing before you buy

Before provisioning a server or picking a vector type, do one five-line memory calculation. Unlike B-trees, which read tidy sequential pages, HNSW hops unpredictably all over the graph on every single query.

```python run Will it fit in memory?
def index_gb(n, dims, bytes_per=4, m=16):
    return n * (dims * bytes_per + m * 2 * 4 * 1.1) / 1e9      # vectors + graph links, roughly
for n in (100_000, 1_000_000, 20_000_000):
    print(f"{n:>11,} x 1536 float32: {index_gb(n, 1536):7.1f} GB   float16: {index_gb(n, 1536, 2):7.1f} GB")
```

Because every graph hop is essentially a random memory access, HNSW is blazingly fast while the index fits inside RAM (Postgres shared buffers plus OS page cache) and catastrophically slow the day it spills onto disk: latency does not degrade smoothly, it falls off a cliff. Track your index size against available RAM, and reach for `float16` (`halfvec`) or shorter Matryoshka dimensions well before you approach that edge.

## In Postgres

You know how it works and how much memory it takes. Now to a real one.

If you already run Postgres, adding an HNSW index with `pgvector` takes a single statement. Use `CONCURRENTLY` in production so building the index does not lock out live writes, then tune `hnsw.ef_search` per session or query to trade milliseconds for recall.

```sql pgvector with an HNSW index
CREATE INDEX CONCURRENTLY chunks_embedding_idx
  ON document_chunks USING hnsw (embedding vector_cosine_ops);

SET hnsw.ef_search = 100;          -- higher: better recall, slower

EXPLAIN ANALYZE
SELECT id, content FROM document_chunks
ORDER BY embedding <=> $1          -- must match the index operator
LIMIT 10;
```

Watch out for one silent trap: if your index was built with `vector_cosine_ops` (`<=>`) and your query orders by `<->` or `<#>`, Postgres does not complain. It simply ignores your HNSW index and falls back to a slow full-table scan. Always inspect `EXPLAIN ANALYZE` after creating an index to confirm the planner is actually using it.

In the first statement, `document_chunks` is the table, `embedding` the column with the vectors, and `<=>` is Postgres's sign for cosine distance.

## Filters are the hard part

Pure vector search ("find the 10 nearest chunks in the whole table") is the easy benchmark case. Real products almost always need **filtered search**: *"find the 10 nearest chunks that belong to tenant 42, are not archived, and that this specific user has permission to read."*

That innocent `WHERE` clause breaks naive indexes badly. If an index first fetches the global top 40 nearest neighbours and your filter then throws away 39 of them because they belong to other tenants, the user gets a single lonely result, or none at all, even when hundreds of relevant documents exist in their own workspace. You avoid this by filtering inside the index, using iterative scans, partitioning by tenant, or over-fetching smartly. Above all, always test retrieval quality and latency as your *most restricted* user, never only as an admin who can see every row.

```note pitfall Post-filtering returns zero chunks for restricted tenants
When an HNSW index grabs the global top 40 nearest neighbours and applies `WHERE tenant_id = $1` afterwards, a small tenant holding 0.5% of a million-row table regularly gets zero results even when they uploaded the exact answer yesterday. Because the query succeeds with HTTP `200`, dashboards look green while users see "not found" on every search. Always test with a tiny tenant inside a full-size table and enable `hnsw.iterative_scan`, tenant partitioning, or in-index pre-filtering before launch.
```

## Filters: four strategies

So a filter and an index get in each other's way. There are four ways to deal with it.

How you should combine a `WHERE` clause with vector search depends mostly on **selectivity**: what fraction of the table survives the filter. Four distinct execution strategies cover nearly every real workload:

| Strategy | How | Fits |
|---|---|---|
| Filter first, then exact | Normal index finds the rows, compare all of them | The filter leaves few (say under 50,000) |
| Search first, then filter | Fetch 10 × k, drop the forbidden ones | The filter removes little |
| Iterative scan | Keep searching until k rows pass | General use. pgvector 0.8 and later: `hnsw.iterative_scan` |
| Partition | One index per tenant or group | Few large tenants |

Modern planners like `pgvector` 0.8's iterative scans handle mixed workloads far better than early versions did, yet you should never take the planner on faith. Run `EXPLAIN ANALYZE` on two extremes: a narrow user who can only read 10 documents and an admin who can see the whole corpus. Both queries need to return full results quickly.

## Living with an index

Vector indexes are not "create once and forget" infrastructure. Their health degrades over months of updates and deletes unless you build a few operational habits around them:

- **Load first, index afterwards.** Bulk-loading a million rows and then creating the HNSW index is much faster (and produces a cleaner graph) than inserting rows one by one into a live index.
- **Give the build enough memory** (`maintenance_work_mem` in Postgres). Running an HNSW build with too little RAM forces disk spills that turn a five-minute build into a five-hour one.
- **Deletes leave tombstones and holes.** After heavy churn, graph traversal slows down and recall silently sags. Keep autovacuum healthy and schedule periodic `REINDEX CONCURRENTLY` runs on high-churn tables.
- **Monitor recall, not just latency.** Once a day, run 100 saved benchmark queries both via exact scan and via the index and log Recall@10. Users immediately complain when search gets slow; nobody ever files a bug ticket saying "I wasn't shown a document I didn't know existed."
- **Always back up the source text**, not just the vectors. Vectors are derived artefacts that can always be regenerated; your clean source text and permissions are the irreplaceable asset.

## Do you need a separate vector database?

All of this ran in Postgres. Many people will tell you that you need a special database.

Dedicated vector databases are impressive pieces of engineering, yet adding a second database to your stack carries a real ongoing cost: two systems that have to stay in sync, two backup and disaster-recovery procedures, no cross-store ACID transactions, and an eventual sync bug that wakes somebody up at 3 a.m.

Stay with Postgres as long as your working index fits comfortably in memory on one machine and you value clean joins, row-level security, transactional updates, and a single operational surface. That covers far more companies than marketing blogs admit: easily millions of chunks with `halfvec` or quantized indexes. Reach for a specialised vector store when you genuinely outgrow a single node, face very high filtered query throughput across tens of millions of vectors, or need managed sharding and built-in hybrid pipelines out of the box.

```note production pgvector vs dedicated vector databases
If you already run Postgres, `pgvector` (with `halfvec` HNSW) or `pgvectorscale` (DiskANN) cleanly handles 1 to 10 million chunks while giving you ACID transactions, relational joins, and Row-Level Security in one database. Adopt a dedicated store (Qdrant, Turbopuffer, Pinecone, or Weaviate) only when you exceed tens of millions of vectors, require high-QPS sharded filtering, want object-storage-backed serverless namespaces per tenant, or do not run Postgres in the first place.
```

## If you do choose a separate system

If scale or latency genuinely earns a dedicated vector database, evaluate candidates on the unglamorous day-two questions rather than synthetic QPS benchmarks: how well does it filter *during* search, does it support native hybrid BM25 + vectors, how cleanly are tenants isolated, how fast do deletions actually take effect for compliance, how do backups and point-in-time restores work, what does it cost while idle, and how cleanly can you export your data if you ever leave?

Once you adopt a second store, treat synchronisation as a first-class system. Write every change to Postgres first as the single source of truth, push indexing jobs through a durable queue (or transactional outbox), and run a nightly reconciliation check comparing document counts and content hashes between Postgres and the vector store so silent drift gets caught before customers notice.

## What to remember

- Begin with exact search. Up to some tens of thousands of vectors, nothing else is needed.
- An index is fast because it does not look everywhere. So it sometimes misses. Measure how often.
- In HNSW, `ef_search` is the setting you can change at any time: wider is better and slower.
- An index must fit into memory. Do the calculation first.
- Test filters with your smallest customer, not as an administrator.

Even a perfect index only finds what the vectors can express, and you know that they are weak on codes and names. [The next chapter](#/c/hybrid-and-reranking) adds a second search, and a judge. To write an index yourself, build [the vector database](#/b/vector-database).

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
