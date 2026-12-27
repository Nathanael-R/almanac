---
title: A vector database from scratch
level: Medium
summary: Pinecone, Qdrant, and pgvector all solve one core problem: finding the closest matches among millions of vectors in milliseconds. Build your own from scratch so index types, recall knobs, and crash recovery become clear engineering choices.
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

## Where you see this in real products

Whenever a product needs to search by meaning rather than exact keywords, a vector index is sitting right underneath the surface:

- **Search, RAG, and recommendations.** Vector databases retrieve relevant knowledge-base chunks for AI assistants, power "visually or semantically similar" product recommendations, and catch near-duplicate records across large catalogs.
- **Three common shapes in the stack.** Depending on scale and infrastructure, teams run vector search as a managed service (Pinecone, Qdrant, Weaviate, Milvus), as a database extension inside existing Postgres (`pgvector`), or as an in-process library (`FAISS`). Every one of them trades off memory, speed, and recall using the same index ideas you build here.

## What to look for on an engineering team

Open the database migrations or index config and look for parameters like `hnsw`, `ivfflat`, `m`, `ef_search`, `nprobe`, or `lists`. Then ask a question that surprisingly few teams can answer: *have we measured our approximate index's recall against exact brute-force search?* A misconfigured index can drops the right document 20% of the time while returning results in three milliseconds, making everyone blame the LLM. Also check scale honestly: if the dataset holds fewer than 100,000 vectors, an exact scan inside Postgres is often fast enough, simpler to operate, and 100% accurate with zero index tuning.

## Production stack, trade-offs, and what blows up

The pure-Python clustered index and write-ahead log you build here show how approximate search works; in production, teams pick `pgvector`/`pgvectorscale` inside `Postgres`, hybrid engines (`Elasticsearch`, `Vespa`), or dedicated stores (`Qdrant`, `Turbopuffer`, `Pinecone`). The trade-off is operational unity versus scale: `Postgres` gives you ACID transactions, joins, and row-level ACLs in one place, while dedicated stores handle huge corpora with lower tail latency at the cost of dual-write sync bugs.

- **Applying metadata or permission filters after top-K ANN retrieval:** when a user can see only 2% of documents, post-filtering returns empty results, or leaks unauthorized snippets if ACLs lag source edits.
- **Letting deleted-document tombstones pile up without compaction:** recall silently degrades and memory swells until latency spikes or an uncompacted node OOMs under load.
- **Dual-writing primary records and vectors without an outbox:** deleted or edited documents linger in the index, making the app cite stale prices or revoked policies.
