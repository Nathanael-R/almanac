---
title: A vector database from scratch
level: Medium
summary: Pinecone, Qdrant, pgvector and the others answer one question: which of these million vectors are nearest to this one? Build one, and its settings become choices instead of mysteries.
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

## Where you meet it

- **Every RAG system**, semantic search, recommendations ("similar items") and duplicate detection.
- **As a product** (Pinecone, Weaviate, Qdrant, Milvus), **as an extension** (pgvector in Postgres) or **as a library** (FAISS).

## If you join a team that uses it

Find the index type and its settings: `hnsw`, `ivfflat`, `m`, `ef_search`, `nprobe`, `lists`. Then ask: *what is our recall against exact search?* Many teams have never measured it. With under 100,000 vectors, ask whether an index is needed at all.
