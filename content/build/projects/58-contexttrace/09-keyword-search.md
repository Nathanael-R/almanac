---
title: Find the exact word
stage: Make it searchable
file: keyword_search.py
node: search
gives: Error codes and product names are found too
prod: Postgres `tsvector`, Elasticsearch, and OpenSearch run BM25 at production scale. Teams that rely on vector search alone get burned when users search for exact SKU numbers, error codes like `E-4012`, or legal clause IDs that dense embeddings blur together.
deep: hybrid-and-reranking#Keyword search is not obsolete | hybrid-and-reranking#Reading the BM25 formula | embeddings#Where vectors fail
---
Embeddings are good at meaning and bad at codes. To them, `E-4012` and `E-4031` are nearly the same thing. To your customer they are not.

```play The same question, two ways
text q = What does error E-4012 mean? :: Question
===
from vector_search import search
from keyword_search import keyword_search
from toolkit import chunks_of, embed
import view
cs = chunks_of()
short = lambda r: r["content"].replace("\n", ": ")[:58] + "…"
view.bars([(short(r), r["score"]) for r in search(embed(q), cs, 3)], "By meaning")
kw = keyword_search(q, cs, 3)
top = max([r["score"] for r in kw] or [1])
view.bars([(short(r), r["score"]) for r in kw], "By exact words", top=top or 1)
```

The classic formula is [[bm25|BM25]]. Three ideas: a rare word counts more than a common one, the tenth repeat counts less than the second, and long texts do not win just by being long.

```build
=== task
Finish the score. Count each question word as `idf * tf * (k1 + 1) / (tf + k1 * (1 - b + b * length / average))`, and drop chunks that match nothing.
=== starter
import math
from collections import Counter
from toolkit import words

def keyword_search(question: str, chunks: list[dict], k: int = 3, k1: float = 1.5, b: float = 0.75) -> list[dict]:
    docs = [Counter(words(c["content"])) for c in chunks]
    n = len(docs)
    average = sum(sum(d.values()) for d in docs) / n if n else 0
    results = []
    for c, d in zip(chunks, docs):
        length, score = sum(d.values()), 0.0
        for w in set(words(question)):
            tf = d[w]
            df = sum(1 for other in docs if other[w])
            idf = math.log(1 + (n - df + 0.5) / (df + 0.5))
            score += tf
        results.append({**c, "score": score})
    results.sort(key=lambda r: (-r["score"], r["id"]))
    return results[:k]
=== lines
Counter(words :: A `Counter` is a dictionary from word to how often it appears. Real engines store it the other way round, from word to documents. That is an **inverted index**, like the one at the back of a book, and it is why keyword search is fast.
df = sum :: **Document frequency**: in how many chunks does this word appear at all? "the" is everywhere, `e-4012` is in one.
idf = :: **Inverse document frequency**: the rarer the word, the bigger the number. This single idea makes the error code outweigh all the small words.
score += tf :: Plain counting. A chunk that says "the" nine times beats the one with the error code. Replace this line.
results.append :: A chunk with score 0 shares no word with the question. Leave it out: "nothing found" is useful information, and step 10 depends on it.
=== check
Finds the exact code :: "E-4012" in keyword_search("What does error E-4012 mean?", _chunks(), 1)[0]["content"]
A rare word beats a common one repeated :: keyword_search("the zebra", _two(), 1)[0]["id"] == "z" :: Multiply by `idf`.
Repeats count less and less :: _gain() :: The denominator needs `tf` in it.
No match, no result :: keyword_search("xylophone", _two()) == [] :: Append only when `score > 0`.
=== helpers
def _chunks():
    from toolkit import chunks_of
    return chunks_of()
def _two():
    return [{"id": "a", "content": "the the the the cat sat on the mat"}, {"id": "z", "content": "a zebra sat on a mat over there"}, {"id": "c", "content": "the dog ran after the cat"}]
def _gain():
    s = lambda t: next((r["score"] for r in keyword_search("cat", [{"id": "a", "content": t}, {"id": "b", "content": "dog dog dog dog"}]) if r["id"] == "a"), 0)
    one, two, three = s("cat x x x"), s("cat cat x x"), s("cat cat cat x")
    return three - two < two - one
=== hint
Replace `score += tf` with the formula from the task, using `length / average`. Then wrap the `append` in `if score > 0:`.
=== solution
import math
from collections import Counter
from toolkit import words

def keyword_search(question: str, chunks: list[dict], k: int = 3, k1: float = 1.5, b: float = 0.75) -> list[dict]:
    docs = [Counter(words(c["content"])) for c in chunks]
    n = len(docs)
    average = sum(sum(d.values()) for d in docs) / n if n else 0
    results = []
    for c, d in zip(chunks, docs):
        length, score = sum(d.values()), 0.0
        for w in set(words(question)):
            tf = d[w]
            df = sum(1 for other in docs if other[w])
            idf = math.log(1 + (n - df + 0.5) / (df + 0.5))
            score += idf * tf * (k1 + 1) / (tf + k1 * (1 - b + b * length / average))
        if score > 0:
            results.append({**c, "score": score})
    results.sort(key=lambda r: (-r["score"], r["id"]))
    return results[:k]
```

```work Ravi, search
"Is this purely [[dense-retrieval|dense]], or do you have a [[bm25|sparse]] side as well?"
- "Dense. Embeddings are newer." >> Newer, and blind to part numbers, names and codes. Ravi is about to show you one.
+ "Both. BM25 catches codes and names that the embedding blurs." >> "Dense" is vectors, "sparse" is keywords. Now you speak the same language.
- "It's sparse, we only have a few documents." >> Sparse says nothing about how many documents there are. It means a vector with one slot per word, mostly zeros.
```
