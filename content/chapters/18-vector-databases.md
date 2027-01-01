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

Many people set up a special database before they even have ten thousand texts. There is no hurry. You can simply compare the question with **every** text. This is called **exact search**. It is easy, there is nothing to adjust, and it never misses anything. Today's computers do that with tens of thousands of texts in a few milliseconds.

```note contexttrace Start without an index
If you have up to some tens of thousands of entries, just compare the question with all of them. It takes milliseconds and never misses anything. This is enough for **ContextTrace**, for **Image search** and for a first **Recommender**.

Think about an index when you get close to 100,000 entries, or when you can measure that the search has become too slow.
```

## Approximate search

If you have hundreds of thousands or millions of texts, that takes too long. Then you need an index. It sorts the texts beforehand, so that only a small part has to be looked at for each question. It may miss one now and then. So it is called **approximate nearest neighbour**, or **ANN** for short.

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

HNSW has a difficult name, but the idea is simple. You are looking for a house in a foreign country. You don't try every street from the border on. First you take the motorway to the right city. Then you take a main road to the right part of town. Only at the end do you need the small streets.

HNSW builds such a network of roads for your texts. At the top, there are only a few points with long ways between them. From each point, you always go to the neighbour that is closest to your question. If there is none that is closer, you go down a level, until you are at the bottom.

Run the small version below. `ef` says how many candidates it keeps in mind. Watch how it finds more if you raise `ef`, and still only looks at a small part of the 3,000 points:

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

Now the three settings make sense:

- `M` is how many roads start at each point. More roads find more, but need more memory.
- `ef_construction` is how carefully the network is built. More care takes longer, but makes it better.
- `ef_search` is how many candidates you keep in mind while searching.

Only the last one can be changed at any time, without building everything again.

## Sizing before you buy

Before you rent a server, do a short sum: how much memory do I need? That matters more here than with an ordinary index, because HNSW jumps all over the place while it searches.

```python run Will it fit in memory?
def index_gb(n, dims, bytes_per=4, m=16):
    return n * (dims * bytes_per + m * 2 * 4 * 1.1) / 1e9      # vectors + graph links, roughly
for n in (100_000, 1_000_000, 20_000_000):
    print(f"{n:>11,} x 1536 float32: {index_gb(n, 1536):7.1f} GB   float16: {index_gb(n, 1536, 2):7.1f} GB")
```

As long as everything fits into the fast memory, it is very quick. If it doesn't fit any more, each jump has to go to the slow disk. It doesn't get a little slower then, but suddenly very much slower. So keep an eye on the size of the index. Make the numbers smaller **before** it gets tight, for example with `halfvec`.

## In Postgres

You know how it works and how much memory it takes. Now to a real one.

If you already use Postgres, one line is enough for an HNSW index. `CONCURRENTLY` means that others can go on writing while it is being built. With `hnsw.ef_search`, you decide if it should be faster or more thorough.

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

This harmless `WHERE` can spoil your results. The index first brings the 40 best from **all** customers. Then the filter throws out everything that belongs to others. Perhaps only one is left, or none, although this customer has hundreds of matching texts.

There are several ways out. You can filter while searching, keep on searching until there are enough, or give each customer a part of their own. Above all, test it as the user who may see the **least**. An admin sees everything and will never notice the problem.

```note pitfall The small customer who never finds anything
The index brings the 40 best matches from **all** customers. Only then are those of other customers thrown out. A small customer has only a tiny share of the entries. So perhaps none of the 40 belongs to them, and they see "nothing found", although the answer is there.

There is no error, so you don't notice. Test it: create a tiny customer in a large table. And let the database filter **during** the search. In pgvector, the setting is called `hnsw.iterative_scan`.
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

- **First put everything in, and then build the index.** With a million rows, this is much faster than adding them one by one to a finished index. And the index gets better.
- **Give the build enough memory** (`maintenance_work_mem` in Postgres). Running an HNSW build with too little RAM forces disk spills that turn a five-minute build into a five-hour one.
- **Deleting leaves holes.** If you delete and change a lot, the index gets slower and finds less, and nobody tells you. In Postgres, let the automatic clean-up (autovacuum) run, and rebuild the index now and then with `REINDEX CONCURRENTLY`.
- **Don't only measure how fast it is, but also if it finds the right things.** Once a day, ask 100 questions in both ways, exactly and with the index, and compare. If a search is slow, people complain. But nobody will ever write, "I wasn't shown a document that I know nothing about."
- **Always back up the texts.** You can work out the numbers again at any time, but not the texts.

## Do you need a separate vector database?

All of this ran in Postgres. Many people will tell you that you need a special database.

Special vector databases are great. But a second database also means more work. Both have to have the same content, and both need backups. And one day, they will no longer match, probably at three in the morning.

So stay with Postgres as long as the index fits into the memory of one computer. That is enough for several million texts, and so for most companies. Take a special one if you have tens of millions and very many searches at once, or if one computer is no longer enough.

```note production Do you need a special database?
If you already use Postgres, stay with it. With the addition `pgvector`, it can handle several million entries, and everything stays in one place: texts, customers and rights.

A special vector database, such as Qdrant or Pinecone, is worth it if you have tens of millions of entries and very many searches, or if you don't use Postgres anyway.
```

## If you do choose a separate system

If you really need one, don't look at the speed records. Ask the boring questions. Can it filter **while** it searches? Can it search for words too? Are customers kept apart? How quickly is something really deleted? How do backups work? What does it cost if nobody uses it? And how do you get your data out again?

With two databases, one of them has to be in charge. Write everything to Postgres first. From there, a job brings it to the other one, and tries again if something fails. Each night, compare the two: are there the same number of texts, and are they the same? Then you will notice a mistake before your customers do.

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
