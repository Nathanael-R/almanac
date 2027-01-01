---
title: Keyword search: find the exact word
stage: Make it searchable
file: keyword_search.py
node: search
gives: Error codes and product names are found too
prod: Elasticsearch, OpenSearch and Postgres `tsvector` do keyword search for real. You need it next to vector search, because people look for things like part numbers, `E-4012` or a clause ID, and embeddings blur those together.
deep: hybrid-and-reranking#Keyword search is not obsolete | hybrid-and-reranking#Reading the BM25 formula | embeddings#Where vectors fail
---
A customer writes: "What does error E-4012 mean?" In the handbook, there are two similar codes: E-4012 and E-4031. For an embedding they are nearly the same thing, some error code. For the customer, the difference is everything.

Codes, names, article numbers and paragraphs have no meaning that could be similar. They match, or they do not. For these you need the old, proven search by words, and its best-known formula is [[bm25|BM25]].

## Three simple ideas

**1. Rare words count more.** "The" is in every chunk, and says nothing. "E-4012" is in only one. This value is called **idf**:

```python
import math

n = 1000
for word, df in [("the", 990), ("leave", 40), ("e-4012", 1)]:
    print(f"{word:7} in {df:3} chunks, idf {math.log(1 + (n - df + 0.5) / (df + 0.5)):.2f}")
```

```output
the     in 990 chunks, idf 0.01
leave   in  40 chunks, idf 3.21
e-4012  in   1 chunks, idf 6.50
```

**2. Repeating helps less and less.** A chunk that contains "leave" ten times is not ten times as good as one that contains it once:

```python
k1 = 1.5
for tf in [1, 2, 5, 10, 100]:
    print(tf, "times:", round(tf * (k1 + 1) / (tf + k1), 2))
```

```output
1 times: 1.0
2 times: 1.43
5 times: 1.92
10 times: 2.17
100 times: 2.46
```

The value approaches 2.5 and never gets above it.

**3. Long texts have no advantage.** They contain more words, and so more hits by chance. So the length is compared with the average. This is done by the part with `b`.

Together, this gives for each word of the question:

`idf × tf × (k1 + 1) / (tf + k1 × (1 - b + b × length / average))`

You need not learn it by heart. Look at which part stands for which idea.

## No match, no result

A chunk that does not contain a single word of the question gets the score 0, and should not appear at all. Unlike vector search, this one can say "nothing found", and that is valuable information.

```predict
Q: Which question will keyword search answer **worse** than vector search?
- "What does E-4031 mean?" >> This is its speciality.
+ "Can I do my job from home?" >> The handbook says "work remotely". The words are different, only the meaning is the same.
- "Who is the engineering lead?" >> These words are in the text exactly like this.
```

```build
=== task
The loop calculates `tf`, `df` and `idf` already, but then it only counts words.

1. Replace `score += tf` with the full formula.
2. Add a chunk to the results only if its score is above 0.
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

## What you have now

Two searches with opposite strengths: one understands paraphrases, and the other finds exact words. Try the same question with both in the experiment.

So which one should you use? Both. But their scores do not fit together.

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

```work Ravi, search
"Is this purely [[dense-retrieval|dense]], or do you have a [[bm25|sparse]] side as well?"
- "Dense. Embeddings are newer." >> Newer, and blind to part numbers, names and codes. Ravi is about to show you one.
+ "Both. BM25 catches codes and names that the embedding blurs." >> "Dense" is vectors, "sparse" is keywords. Now you speak the same language.
- "It's sparse, we only have a few documents." >> Sparse says nothing about how many documents there are. It means a vector with one slot per word, mostly zeros.
```
