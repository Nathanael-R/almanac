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

Searching by meaning is so impressive that many people think that the old word search is out of date. That is a mistake. If you are looking for a part number, a name, a paragraph of a law or a rare technical word, nothing beats a search for the exact word.

The usual method is called **BM25**. It gives points for each word. Rare words get more points than common ones. If a word appears ten times, that isn't ten times as good. And long texts get no advantage for being long. It needs no AI, costs almost nothing, and you can always see why something came first.

The program below sorts four short texts for the search "damaged equipment". One has "equipment" in it twice. Another has "damaged" once and "equipment" once. Which should be first?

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

Behind each part of this short function, there is a simple rule:

1. **Rare words carry the signal (`idf`).** Seeing `"damaged"` in 1 out of 4 documents says far more than seeing `"equipment"` in half of them.
2. **Saying it again brings little (`k1`).** If a word appears three times, that is better than once. But thirty times is hardly better than ten. So nobody can get to the top just by repeating a word. If you set `k1 = 0`, it only matters if the word is there at all.
3. **Long documents get damped (`b`).** A 20-page manual naturally mentions more query words by pure chance than a concise three-line FAQ. Setting `b = 0` turns length normalisation off.

The usual settings, `k1 = 1.2` and `b = 0.75`, work nearly everywhere. If all your pieces are about the same length, `b` hardly matters. If you search short titles, a lower `k1` can help.

In real production search, **the text analyzer matters far more than tuning `k1` or `b`**. Does `"cancelled"` stem down to match `"cancel"`? Does `"ERR-4021"` stay one token or split into `"err"` and `"4021"`? Are accents folded (`café` → `cafe`)? Does German `"Kündigungsfrist"` split into searchable parts? Whenever keyword search disappoints, do not guess. Print the exact tokens your analyzer produced for both the query *and* the document. Nine times out of ten, the bug jumps straight off the screen.

## Combine by rank, not by score

Now you have two lists, one from each search, and need one. Can't you just add up the points? No, because they aren't on the same scale. BM25 may give `14.2`, while the other search only goes up to `1`. That would be like adding kilometres and degrees. The larger numbers would always win.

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

There is another way, called **weighted score fusion**. You bring both lists onto the same scale, from 0 to 1, and take an average. Then you can still see if something won clearly or only just. But you have to decide how much each list counts, and try that out with your own questions. The comparison below shows a case where RRF makes a mistake:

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

Document `A` contains the exact error code. In the word search, it is far ahead (`14.2` to `5.1`), but in the other one, it is only fourth. RRF only looks at the places. So it puts `B` first, and that is wrong.

You can still stay with RRF, because it is so simple. If a question looks like a code or a part number, let the word search count for more. Or let the second model that sorts the results put it right.

## Rerank the shortlist

You now have one good list of perhaps eighty candidates. The model should read five of them.

One weakness is left, even with both searches. The list of numbers for each text was worked out **before** anybody asked a question. So it can't take the question into account. Small things, such as a "not" or a condition, easily get lost.

A **reranker** makes up for that. It reads the question and a text **together**, and judges how well this text answers this question. It is much more exact, but far too slow for a million texts. So you divide up the work: the quick search finds a few dozen, and the reranker puts them in order:

```flow The standard pipeline
Keyword search | top 50 -> Merge with vector results | about 80 unique -> Rerank | score each with the question -> Send the best 5
```

You can use a model made for this, or ask a small, fast language model. It takes another 0.1 to 0.3 seconds. That is nearly always worth it.

```lab retrieval
```

## What a reranker sees that an embedder cannot

Why is it so much better at this? Think back to attention, from [the chapter on transformers](#/c/transformers). An embedding model is a **bi-encoder**: it encodes `"Can contractors claim travel?"` on its own and encodes your travel policy chunk completely separately, months earlier, before that question ever existed. By the time you compute their cosine similarity, all token-to-token nuance is gone.

This kind of model is called a **cross-encoder**. Question and text go in together, so each word of the question can look at each word of the text. `"contractors"` meets `"full-time employees only"`, and the model sees at once that this text doesn't apply. That is why it is so good at "not", at exceptions and at dates.

| Reranker | Speed | Notes |
|---|---|---|
| Small cross-encoder, your own | Tens of ms for 50 pairs on a GPU | Cheapest at volume |
| Hosted rerank API | 100 to 300 ms | Easiest start |
| Small language model ordering a list | Around a second | Follows instructions such as "prefer newer policies" |
| Late interaction (ColBERT) | Fast | Keeps a vector per token. Large index |

Check how much your reranker can read. Many can only take 512 tokens, for question **and** text together. The rest is cut off without a warning. If the important part is at the end, it is never read.

```note pitfall The end of the text that nobody read
Many free rerankers can read only 512 tokens, for question and passage **together**. They just cut off the rest and don't tell you. If the important exception is in the last sentence, it is never seen.

So either keep your passages well below that, or take a reranker that can read more.
```

## Similar is not the same as useful

Even a good reranker has one weakness: it likes repetition. Suppose three texts say how many days of holiday you get, and a fourth says how many you can take into the next year. If you take the best three, you get the same thing three times, and the fourth is missing.

**Maximal Marginal Relevance**, or **MMR**, helps with that. You choose one text after another. Each gets points for fitting the question, and loses points if it says the same as one you already have. Run it and compare:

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

You can spend weeks on complicated agents while simple things are still missing. So go in this order. The steps at the top bring the most for the least work:

1. Clean chunks with headings and titles attached.
2. Hybrid search (BM25 alongside vectors, fused with RRF).
3. Reranking on the top 50–100 candidates.
4. Query rewriting (for messy multi-turn follow-ups).
5. Anything cleverer, like decomposition or agentic search.

Measure after each step, and look at two numbers: is the right text among the best **50**, and is it among the best **5**?

- It isn't among the best 50. Then a reranker can't help either. Look at how you cut the texts, and at both searches.
- It is among the best 50, but not the best 5. Then a reranker is exactly what you need.

```note contexttrace You don't need a second database for this
In **ContextTrace**, you can search by words and by meaning in the same Postgres database, because it can do both.

One thing to know: Postgres' own ranking for words doesn't consider how rare a word is. So it isn't real BM25. But it still helps a lot with names and codes. If you need more later, there are additions for that, such as `pg_search`.
```

## Budget the milliseconds

Each of these steps takes time, and somebody is waiting.

Each step takes time before the first word appears. So write down how much each may take. For example: rewriting the question `300 ms`, making the embedding `50 ms`, both searches together `40 ms`, sorting `150 ms`, and the first word from the model `600 ms`. Together, that is a little over a second, which still feels quick.

Three tricks keep it fast. Run both searches at the same time. Don't rewrite the question if it is clear already. And set a limit for the reranker, for example `400 ms`. If it takes longer, use the order from before. **A slightly worse answer is better than an error.**

```note production What to begin with
One Postgres database with both kinds of search is enough for most apps. Special search engines such as Elasticsearch are worth it for many languages or very large amounts of data.

For the reranker, use a provider first, with a time limit of 0.4 seconds. If it takes longer, show the results as they are. Running your own is only worth it with very many searches.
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
