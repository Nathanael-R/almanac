---
title: ContextTrace: answers from company documents
level: Large
summary: Build the AI system companies ask for most: a grounded assistant that answers questions over private documents with verifiable citations, and knows when to say "I don't know." Across 40 files, you take it from raw uploads to a running service.
teaches: RAG from end to end, plus the software around it that makes it survive real users
brief: contexttrace
run: python serve.py
milestones: Take in a document :: The same file sent twice is stored once | Cut it into chunks :: Documents become passages that keep their heading | Make it searchable :: A question finds the right passage, by meaning and by exact word | Index it by itself :: Work survives a crash, an outage and a new version | Answer, or say no :: Answers carry proof, and weak evidence gets an honest no | Prove it works :: You can say how good it is, with a number | Run it for real :: It is traced, priced, cached and protected | Give it hands :: It can act, but only with approval | Ship it and keep it healthy :: A bad change is stopped, or rolled back | One running service :: All of it runs as one service, with a database, a worker, an API and a page
---
```play Ask it something
text question = How many vacation days do employees get? :: Your question
===
from system import ask
import view
r = ask(question)
view.message("Answer", r["answer"], "good" if r["state"] == "answered" else "")
```

## Where you see this in real products

Retrieval-augmented generation (RAG) is the most common architecture in enterprise AI because private knowledge changes constantly and fabricated answers break user trust immediately:

- **Workplace search and support assistants.** Products like Glean, Notion AI, and Zendesk's help bots (plus the internal "ask our wiki" assistant almost every company builds) all rely on this exact end-to-end pipeline: ingesting files cleanly, combining keyword and vector search, reranking candidates, and grounding answers in retrieved passages.
- **High-stakes domains.** In legal review, clinical guidelines, compliance, and technical support, a fluent paragraph without clickable, verifiable citations is unusable. Equally important is abstention: refusing cleanly when the evidence is missing or weak instead of guessing.

## What to look for on an engineering team

When a RAG assistant gives a wrong answer, avoid jumping straight to the system prompt. Instead, take one real failure and trace it backward through the pipeline: *was the right document even indexed, did retrieval fetch the right chunk, did that chunk survive reranking and the token budget, or did the model see the answer and ignore it?* Pinpointing the exact stage where the truth was lost tells you where to invest your time. On most teams, the bottleneck turns out to be chunking or retrieval while people are rewriting the prompt for the tenth time.

## Production stack, trade-offs, and what blows up

The pure-Python pipeline you build here stores chunks and embeddings in SQLite; production teams graduate to **PostgreSQL with `pgvector` + `pg_search` (BM25)** for unified transactional integrity, or dedicated hybrid engines like **Qdrant**, **Turbopuffer**, **Weaviate**, and **Elasticsearch**, paired with **Cohere Rerank** or cross-encoder rerankers and **Unstructured**/**Docling** parsers. Staying inside Postgres keeps permissions and transactions simple up to tens of millions of chunks, while dedicated vector and search clusters buy lower tail latency and independent scaling at the cost of dual-write sync bugs.

- **Dropping ACLs at retrieval time:** Indexing documents without enforcing source permissions lets any user's query surface HR salaries or legal drafts from another department, an immediate cross-tenant or internal data leak.
- **Silent retrieval decay after parser or embedding upgrades:** Changing chunk sizes or swapping embedding models without re-indexing older documents leaves stale vectors stranded, degrading answer accuracy while HTTP 200s stay green.
- **Missing abstention thresholds:** Forcing the model to answer when reranker scores are flat turns missing documentation into confident, cited-looking hallucinations that destroy user trust.
