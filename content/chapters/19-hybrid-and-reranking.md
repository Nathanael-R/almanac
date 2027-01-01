---
title: Hybrid search and reranking
part: Retrieval
minutes: 13
summary: Combine keywords with meaning, then let a slower, smarter model choose the best few.
book: 6:257-273
terms: hybrid search BM25 term-based retrieval reranking reciprocal rank fusion
---
A customer searches for `ERR-4021`. Your [vector search](#/c/embeddings) returns three friendly pages about errors in general, and not the one that explains this code. The method from thirty years ago, which simply looks for the word, would have found it at once. So you use both. And because two lists of results need a final decision, you let a third method choose the best.

After this chapter you can:

- explain how keyword search ranks its results
- combine two rankings that have nothing in common
- say what a reranker does that an embedding cannot
- add these improvements in the right order, and keep the search fast

You need the idea of an embedding, and [attention](#/c/transformers) for one section.

## Keyword search is not obsolete

With all the excitement around embeddings, it is easy to treat classic keyword search like legacy technology. That is a costly mistake. Vector search shines on paraphrases and concepts, yet it fumbles exact product codes, legal citations, people's names, and rare technical jargon, the exact places where lexical matching is unbeatable.

The standard algorithm for keyword search is **BM25**, a scoring formula that rewards documents containing the query's *rarest* words, applies diminishing returns to repeated mentions, and normalises for document length so long pages do not win just by having more text. It needs no neural network, costs virtually nothing to run, and lets you inspect exactly why a document ranked first. The program below ranks four short texts for the search "damaged equipment". One of them contains "equipment" twice, another "damaged" once and "equipment" once. Which should come first?

```python run BM25 in full
import math
from collections import Counter

docs = ["report damaged equipment within 48 hours", "leave requests need 14 days notice",
        "equipment budget and equipment list", "emergency deployment needs approval"]
toks = [d.split() for d in docs]
avg = sum(map(len, toks)) / len(toks)
df = Counter(w for t in toks for w in set(t))

def bm25(query, t, k1=1.2, b=0.75):
    tf, score = Counter(t), 0
    for w in query.split():
        if tf[w]:
            idf = math.log(1 + (len(docs) - df[w] + 0.5) / (df[w] + 0.5))
            score += idf * tf[w] * (k1 + 1) / (tf[w] + k1 * (1 - b + b * len(t) / avg))
    return score

for s, d in sorted(((bm25("damaged equipment", t), d) for t, d in zip(toks, docs)), reverse=True):
    print(round(s, 2), d)
```

Notice why the first document beats `"equipment budget and equipment list"` even though the third document mentions `"equipment"` twice: `"damaged"` only appears once in the whole collection, so matching that rare word outweighs a repeated common one.

## Reading the BM25 formula

The program was short, but one line of it is a formula. Here is what it says.

Every piece of that ten-line BM25 function corresponds to a common-sense rule about text:

1. **Rare words carry the signal (`idf`).** Seeing `"damaged"` in 1 out of 4 documents says far more than seeing `"equipment"` in half of them.
2. **Repetition saturates quickly (`k1`).** Mentioning a keyword three times is stronger than once, yet mentioning it thirty times adds almost nothing, stopping keyword-stuffed pages from gaming the ranking. Setting `k1 = 0` turns BM25 into pure presence-or-absence matching.
3. **Long documents get damped (`b`).** A 20-page manual naturally mentions more query words by pure chance than a concise three-line FAQ. Setting `b = 0` turns length normalisation off.

The classic defaults (`k1 = 1.2`, `b = 0.75`) are remarkably sturdy across most domains. If all your chunks are already cut to roughly the same token length, `b` barely moves the needle; if you search short titles where repeating a word means nothing, lowering `k1` helps.

In real production search, **the text analyzer matters far more than tuning `k1` or `b`**. Does `"cancelled"` stem down to match `"cancel"`? Does `"ERR-4021"` stay one token or split into `"err"` and `"4021"`? Are accents folded (`café` → `cafe`)? Does German `"Kündigungsfrist"` split into searchable parts? Whenever keyword search disappoints, do not guess. Print the exact tokens your analyzer produced for both the query *and* the document. Nine times out of ten, the bug jumps straight off the screen.

## Combine by rank, not by score

Running keyword search and vector search side by side gives you two ranked lists of candidates. Now you need to merge them into one shortlist. Your first instinct might be to add the two scores together, except BM25 outputs unbounded positive numbers (like `14.2`) while cosine similarity lives between `-1` and `1`. Adding them directly lets whichever scale happens to be numerically larger drown out the other.

**Reciprocal rank fusion (RRF)** solves this simply: ignore the raw scores and use only each document's *position* in each list. Every list awards `1 / (k + rank)` points, where `k` (typically `60`) softens the gap between rank 1 and rank 2. A document that sits near the top of *both* lists moves to the front, while strong matches from either list still make the shortlist. Implement RRF below (it is five lines of Python you will reuse often).

```exercise Reciprocal rank fusion
Each ranking is a list of ids, best first. A document earns `1 / (k + rank)` from every list it appears in, with rank starting at 1. Return ids from highest total to lowest.
=== starter
def rrf(rankings, k=60):
    return rankings[0]

keyword = ["a", "b", "c"]
vector = ["c", "a", "d"]
print(rrf([keyword, vector]))
=== check
Agreement wins :: rrf([["a", "b", "c"], ["c", "a", "d"]])[:2] == ["a", "c"]
Nothing is lost :: sorted(rrf([["a", "b"], ["c"]])) == ["a", "b", "c"]
One list stays in order :: rrf([["x", "y", "z"]]) == ["x", "y", "z"]
=== hint
Use a `defaultdict(float)`. Loop with `enumerate(ranking, start=1)`. Then `sorted(scores, key=scores.get, reverse=True)`.
=== solution
from collections import defaultdict

def rrf(rankings, k=60):
    scores = defaultdict(float)
    for ranking in rankings:
        for rank, doc in enumerate(ranking, start=1):
            scores[doc] += 1 / (k + rank)
    return sorted(scores, key=scores.get, reverse=True)

keyword = ["a", "b", "c"]
vector = ["c", "a", "d"]
print(rrf([keyword, vector]))
```

## Two ways to fuse

Throwing away the scores is simple, and sometimes it throws away something you needed.

**RRF** is the right default because it requires zero parameter tuning and handles wildly different score distributions without breaking a sweat. Its one real blind spot is that it throws away *margins*: whether rank 1 beat rank 2 by a hair or by a landslide, RRF gives them nearly identical credit (`1/61` vs `1/62`).

**Weighted score fusion** preserves those margins by normalising both lists onto a shared `[0, 1]` scale and taking a weighted average, at the cost of having to tune the weight on labelled queries (and re-tune when models change). Run the comparison below to see where an exact error-code hit exposes RRF's blind spot:

```python run RRF against weighted scores
keyword = {"A": 14.2, "B": 5.1, "C": 4.9}          # A is an exact match on an error code
vector  = {"B": 0.62, "C": 0.61, "D": 0.60, "A": 0.41}

def rrf(*lists, k=60):
    s = {}
    for l in lists:
        for r, d in enumerate(sorted(l, key=l.get, reverse=True), 1): s[d] = s.get(d, 0) + 1 / (k + r)
    return sorted(s, key=s.get, reverse=True)

def weighted(a, b, w):
    def scale(l):
        lo, hi = min(l.values()), max(l.values())
        return {d: (x - lo) / (hi - lo) for d, x in l.items()}
    a, b = scale(a), scale(b)
    s = {d: w * a.get(d, 0) + (1 - w) * b.get(d, 0) for d in {*a, *b}}
    return sorted(s, key=lambda d: (-s[d], d))
print("RRF:              ", rrf(keyword, vector))
for w in (0.3, 0.5, 0.7): print(f"weight {w} keyword:", weighted(keyword, vector, w))
```

Document `A` crushed the keyword score (`14.2` vs `5.1`) because it matched the exact error code, yet vector search placed it fourth, so RRF demoted `A` behind `B`. If you keep RRF for its simplicity, one lightweight heuristic covers this case cleanly: whenever the user's query looks like an exact identifier, SKU, or error code, give keyword search a higher weight, or rely on your reranker to see the exact match and lift `A` right back to number one.

## Rerank the shortlist

You now have one good list of perhaps eighty candidates. The model should read five of them.

Even great hybrid search shares one structural limitation: an embedding model compresses every chunk into a single static vector *long before it has ever seen the user's question*. Nuances like negation, eligibility conditions, or subtle phrasing get squeezed flat during that compression.

A **reranker** fixes that in a second stage. Instead of scoring pre-computed vectors, it reads the user's question and a candidate chunk *together* in one forward pass and scores how directly that chunk answers that question. It is much more accurate, though far too slow to run over a million documents. That is why retrieval pipelines pair fast, cheap candidate generation with slower, sharper reranking on a small shortlist:

```flow The standard pipeline
Keyword search | top 50 -> Merge with vector results | about 80 unique -> Rerank | score each with the question -> Send the best 5
```

You can run a dedicated cross-encoder reranker (self-hosted or via an API) or ask a fast small language model to rank the candidates. Budget an extra 100 to 300 milliseconds; for most RAG products, it is the single highest-return latency trade you can make.

```lab retrieval
```

## What a reranker sees that an embedder cannot

Why is it so much better at this? Think back to attention, from [the chapter on transformers](#/c/transformers). An embedding model is a **bi-encoder**: it encodes `"Can contractors claim travel?"` on its own and encodes your travel policy chunk completely separately, months earlier, before that question ever existed. By the time you compute their cosine similarity, all token-to-token nuance is gone.

A **cross-encoder reranker** feeds the question and the passage into the same transformer together, separated by a special token. Now every token in the question can attend directly to every token in the passage: `"contractors"` locks straight onto `"full-time employees only"`, and the relevance score drops immediately. That direct cross-attention is why rerankers handle negation, exclusions, dates, and exact entity matching so much better than vectors alone.

| Reranker | Speed | Notes |
|---|---|---|
| Small cross-encoder, your own | Tens of ms for 50 pairs on a GPU | Cheapest at volume |
| Hosted rerank API | 100 to 300 ms | Easiest start |
| Small language model ordering a list | Around a second | Follows instructions such as "prefer newer policies" |
| Late interaction (ColBERT) | Fast | Keeps a vector per token. Large index |

Check your reranker's maximum input length too. Many fast cross-encoders cap out at 512 tokens total for question *plus* chunk; longer chunks get silently truncated at the tail, which means a fact sitting in the final paragraph of a big chunk becomes invisible during reranking.

```note pitfall 512-token reranker truncation hides the answer
Many popular open cross-encoders (`bge-reranker-base`, MiniLM) silently slice off everything past 512 combined tokens for query plus passage. If your ingestion pipeline emits 650-token chunks and a user sends a 120-token question, the reranker never even sees the final third of every chunk, demoting any passage whose exception or dollar limit sits in the closing paragraph with zero warnings logged. Keep chunks safely under the reranker's window or pick a long-context reranker (Cohere, Voyage, Jina, or BGE-M3).
```

## Similar is not the same as useful

Even after a great reranker orders your top candidates, pure relevance scoring has one annoying blind spot: it loves redundancy. If your corpus has three slightly different paragraphs stating the basic annual leave entitlement and a fourth paragraph explaining the carry-over rule, grabbing the top three by raw score hands the LLM the same fact three times and leaves out the carry-over rule altogether.

**Maximal Marginal Relevance (MMR)** builds your final context set greedily one slot at a time, rewarding high relevance *minus* similarity to chunks you have already picked. Run the snippet below to see how MMR trades away redundant copies to surface distinct, useful facts:

```python run Five results, not one result five times
relevance = {"leave A": .90, "leave A copy": .89, "leave A draft": .88, "sick leave": .70, "carry-over rule": .66}
def same(a, b): return 0.95 if a.startswith("leave A") and b.startswith("leave A") else 0.2
def mmr(k, balance=0.6):
    chosen = []
    while len(chosen) < k:
        rest = [d for d in relevance if d not in chosen]
        chosen.append(max(rest, key=lambda d: balance * relevance[d] - (1 - balance) * max((same(d, c) for c in chosen), default=0)))
    return chosen
print("by relevance:", sorted(relevance, key=relevance.get, reverse=True)[:3])
print("with variety:", mmr(3))
```

Sorted by relevance alone, all three places go to the same rule about leave. With variety, the third place goes to the carry-over rule, although its own score is the lowest of all five.

## In what order should you add things?

That makes four improvements in one chapter. Do not build them all at once.

It is easy to spend weeks building multi-hop query agents when your basic retrieval pipeline is still missing obvious wins. Add complexity in the order that gives the best return per hour of engineering work:

1. Clean chunks with headings and titles attached.
2. Hybrid search (BM25 alongside vectors, fused with RRF).
3. Reranking on the top 50–100 candidates.
4. Query rewriting (for messy multi-turn follow-ups).
5. Anything cleverer, like decomposition or agentic search.

Measure your evaluation set after every single step. Look at two numbers side by side: **Recall@50** and **Recall@5**. If the right chunk is missing from your top 50, a reranker cannot magically conjure it up. Go back and fix chunking, embeddings, or keyword indexing. If the right chunk *is* in the top 50 but stuck down at position 18 instead of the top 5, a reranker is the exact surgical fix you need.

```note contexttrace Adding hybrid search without a second database
When you build **ContextTrace** or a catalogue **Recommender** on Postgres, you do not need to deploy Elasticsearch just to go hybrid: Postgres already ships with full-text search via a `tsvector` column and a GIN index alongside `pgvector` (or your own **Vector database** index). Keep one caveat in mind: Postgres's built-in `ts_rank` is not true BM25, because it ignores how rare a term is across the whole corpus (`idf`). Even so, fusing it with vector search via RRF is an immediate leap on exact names, SKUs, and error codes, and extensions like `pg_search` can add full BM25 later when needed.
```

## Budget the milliseconds

Each of these steps takes time, and somebody is waiting.

Every extra retrieval stage adds latency before the user sees their first streamed word, so write your latency budget down explicitly: query rewrite `300 ms` · embed `50 ms` · keyword and vector search together `40 ms` · rerank `150 ms` · time to first LLM token `600 ms`. Added up end to end, that is a little over a second, snappy enough to feel responsive, provided you keep every stage disciplined.

Three practical moves protect that latency budget in production: fire your keyword query and embedding/vector search concurrently instead of sequentially; skip the LLM query rewrite on the first turn when the question already stands on its own; and wrap the reranker in a strict timeout (say `400 ms`) that falls back to the RRF fused order if the reranking API slows down. **Search should degrade gracefully instead of throwing an error page.**

```note production Single-database hybrid vs dedicated search and local rerankers
Postgres with `pgvector` plus `tsvector` (or ParadeDB `pg_search` for true BM25) gives most B2B apps transactional hybrid search with zero extra infrastructure. Move to Elasticsearch, OpenSearch, or Qdrant when you need custom multilingual analyzers, rich faceting, or multi-terabyte indexes. For reranking, start with a hosted API (Cohere Rerank, Voyage, Jina) behind a 400 ms fallback timeout, and self-host an ONNX or TEI cross-encoder once volume crosses roughly 50,000 queries per day.
```

## What to remember

- Keywords find codes and names, vectors find meaning. Use both.
- Combine two lists by position with RRF. It needs no tuning.
- A reranker reads question and passage together. It is slow and good, so give it only the shortlist.
- If the right passage is not among the first fifty, fix the search. If it is there but too low, add a reranker.
- Give every step a time limit, and a simpler way if it fails.

The right five passages are found. In [the next chapter](#/c/rag) a model finally turns them into an answer. To build this search, take [ContextTrace](#/b/contexttrace).

```quiz
Q: Recall@50 is 98% but Recall@5 is 60%. What should you add?
+ A reranker
- A new vector database
- More chunks
> The right text is being found and then ranked too low. Reordering the shortlist solves exactly that.

Q: Why does RRF use ranks instead of scores?
- Ranks are more precise
+ Scores from different systems are not comparable
- It is required by Postgres
> A BM25 score of 7 and a similarity of 0.7 have no common unit. Positions do.

Q: The reranking service times out. What should your search do?
- Return an error
+ Use the fused order and record it
- Wait until it answers
> The order without reranking is a good answer. A page of errors is not. Count how often it happens.

Q: Raising `b` towards 1 in BM25 has which effect?
+ Long documents lose more of their score
- Rare words count less
- Repeated words count more
> `b` controls how strongly length is corrected.
```
