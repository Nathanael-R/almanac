---
title: A vector database from scratch
level: Medium
summary: Search by meaning compares a question with thousands or millions of vectors. You build a database that does this quickly, can be changed while it runs, survives a crash, and answers over HTTP.
teaches: Exact and approximate search, clustering, HNSW, recall, filtering, tombstones
milestones: The parts that do the work :: It finds near vectors fast | The working program :: It survives a crash and answers over HTTP
run: python run.py
brief: search-engine
---
```play Fast or complete?
look :: Sweep it: speed goes down as recall goes up. Every vector database has this dial.
range probes = 1 40 1 4 :: Groups to look into, of 40
===
from clusters import build_index
from probing import search_index, recall_at
from flat import search_flat
from points import VECTORS, QUERIES
import view
vs = VECTORS[:1200]; ix = build_index(vs, 40, rounds=2)
qs = QUERIES[:10]; res = [search_index(ix, vs, q, 10, probes) for q in qs]
rec = sum(recall_at(r[0], [i for i, _ in search_flat(vs, q, 10)]) for r, q in zip(res, qs)) / len(qs)
seen = sum(r[1] for r in res) / len(qs) / len(vs)
view.bars([("Right neighbours found", rec, f"{rec:.0%}", "good" if rec > .9 else "bad"), ("Vectors compared", seen, f"{seen:.0%}")])
```

## What you will build

A [[vector-database]] stores [[embedding|embeddings]], lists of numbers that stand for the meaning of a text or a picture. It answers one question: which stored items are closest to this one? Pinecone, Qdrant and pgvector are well-known examples. You build your own, without any library.

## Before you start

You need to know what an embedding and a dot product are. **Support message sorter** explains both. The later lessons use files and JSON, as in **Chat client**. The helper file `points.py` contains 3,000 invented vectors to try things on.

## How the lessons connect

1. **The simple way.** Compare with everything, which is always right (lesson 1).
2. **Two faster ways.** Group similar vectors (lesson 2) and search a few groups (lesson 3), or walk from neighbour to neighbour (lesson 4). Both sometimes miss something, and you measure how much.
3. **What real users need.** Search only in their own documents (lesson 5), and change or delete entries (lesson 6).
4. **A real database.** Survive a power cut (lesson 7), combine all parts (lesson 8), and make it available to other programs (lesson 9).

## Why this matters at work

Whenever a product searches by meaning, there is a vector index underneath: assistants that answer from documents, "similar products", the search for duplicates.

Look for words such as `hnsw`, `ivfflat`, `ef_search` or `lists` in the settings of your team's database. Then ask: how many of the true results does our index find? Few teams have measured it. If the index misses the right document in one case out of five, everybody blames the language model.

And ask how many vectors there are. Below about 100,000, comparing them all is often fast enough, and it is never wrong.

## In production

Many teams use `pgvector`, an extension of the Postgres database they already have, so documents and vectors stay together. Special vector databases handle larger amounts and are faster, but then the same data lives in two places and has to be kept in step.

What goes wrong most often:

- **Filtering after the search.** Someone who may see only 2% of the documents often gets an empty page.
- **Deleted entries are never cleaned up.** The search gets slower and worse, week after week.
- **A document is deleted, its vector is not.** The assistant keeps quoting a contract that no longer exists.
