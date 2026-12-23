---
title: Hybrid search and reranking
part: Retrieval
minutes: 20
summary: Combine keywords with meaning, then let a slower, smarter model choose the best few.
book: 6:257-273
terms: hybrid search BM25 term-based retrieval reranking reciprocal rank fusion
---
## Keyword search is not obsolete

BM25 scores a document higher when it contains the query's rare words, with less credit for repetition and for long documents. It needs no model, is easy to explain, and wins on names, codes and jargon.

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

"damaged" outweighs two mentions of "equipment", because it is rarer.

## Combine by rank, not by score

BM25 scores and cosine similarities live on different scales, so adding them is meaningless. Reciprocal rank fusion ignores the scores and uses positions.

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

## Rerank the shortlist

An embedding squeezes a chunk into one vector before it has seen the question. A **reranker** reads the question and chunk together and scores how well they fit. It is far more accurate and far too slow to run on everything.

```flow The standard pipeline
Keyword search | top 50 -> Merge with vector results | about 80 unique -> Rerank | score each with the question -> Send the best 5
```

You can use a dedicated reranking model or ask a small language model to order the candidates. Expect tens to hundreds of extra milliseconds.

## In what order should you add things?

1. Clean chunks with titles.
2. Hybrid search.
3. Reranking.
4. Query rewriting.
5. Anything cleverer.

Measure after each. If the right chunk is not in the top 50, a reranker cannot help. If it is in the top 50 but not the top 5, a reranker is exactly what you need.

```note contexttrace Next step for your project
Postgres can do the keyword half with a `tsvector` column and a GIN index, so ContextTrace can go hybrid without a new service. Note that Postgres's `ts_rank` is not BM25: it does not account for how rare a word is. An extension can add that later.
```

## Reading the BM25 formula

Three ideas, multiplied for each query word and then added:

1. **Rare words count more** (`idf`). "damaged" in 1 of 4 documents beats "equipment" in 2 of 4.
2. **Repetition counts less and less** (`k1`). The tenth mention adds almost nothing. With `k1 = 0`, only presence matters.
3. **Long documents get less credit** (`b`), since they mention everything. With `b = 0`, length is ignored.

The defaults `1.2` and `0.75` are good. If your documents have nearly equal length, `b` hardly matters. For titles, where repetition is meaningless, lower `k1`.

**The analyzer matters more than the constants.** Does "cancelled" match "cancel"? Is `ERR-4021` one word or two? Are accents removed? Is German "Kündigungsfrist" split? When keyword search disappoints, print what the analyzer did to the question *and* to the document.

## Two ways to fuse

**RRF** needs no tuning and is the right first choice. Its weakness: it ignores by how much something won. If the top result has a huge lead, RRF does not know.

**Weighted scores** use that information, but scores need a common scale first, and the weight has to be tuned on labelled questions.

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

For the person who typed an error code, `A` is the only right answer, and RRF puts it second. A simple rule fixes this: if the question contains something that looks like an identifier, trust keyword search more.

## What a reranker sees that an embedder cannot

An embedder reads "Can contractors claim travel?" and the passage *separately*. The passage's vector was fixed long before the question existed. A **cross-encoder** reads both at once, so "contractors" in the question can attend to "employees only" in the passage, and the score falls. That is why it understands negations, conditions and exact entities so much better.

| Reranker | Speed | Notes |
|---|---|---|
| Small cross-encoder, your own | Tens of ms for 50 pairs on a GPU | Cheapest at volume |
| Hosted rerank API | 100 to 300 ms | Easiest start |
| Small language model ordering a list | Around a second | Follows instructions such as "prefer newer policies" |
| Late interaction (ColBERT) | Fast | Keeps a vector per token. Large index |

Rerankers have an input limit as well. Long chunks are silently cut, and the answer may be in the part that was cut off.

## Similar is not the same as useful

The top five may be five versions of one paragraph. **Maximal marginal relevance** picks the next result by relevance *minus* similarity to what is already chosen:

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

## Budget the milliseconds

Rewrite 300 · embed 50 · keyword and vector together 40 · rerank 150 · first token 600. That is a little over a second. Run what you can at the same time, skip the rewrite when the question stands alone, and give the reranker a time limit with a fallback to the fused order. **Search should degrade, not fail.**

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
