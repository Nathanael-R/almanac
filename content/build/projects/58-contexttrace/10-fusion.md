---
title: Rank fusion: merge two lists
stage: Make it searchable
file: fusion.py
node: search
gives: One ranking from two kinds of search
prod: Elasticsearch, Qdrant and Azure AI Search have this built in, under the name RRF. Teams like it because you don't need training data, and you don't have to make two kinds of score comparable.
deep: hybrid-and-reranking#Combine by rank, not by score | hybrid-and-reranking#Two ways to fuse | advanced-retrieval#Fix the question
---
You ask both searches, and get two lists. The best result of the vector search has a score of 0.83, and that of the keyword search 7.4. Which one is better? You cannot say. It is like asking whether 20 degrees is more than 3 kilometres. If you add the numbers, the keyword search always wins, simply because its numbers are larger.

## Use the places instead

Forget the scores, and look only at the **place** in each list. First place is first place, everywhere. Each list gives points, and a chunk that is in both lists gets points from both. This is [[rrf|reciprocal rank fusion]], and the combination of both searches is called [[hybrid-search]].

`points = 1 / (60 + place)`

```python
by_meaning = ["remote", "leave", "travel"]
by_words = ["errors", "leave", "claims"]
for name in ["remote", "errors", "leave"]:
    points = 0
    for ranking in (by_meaning, by_words):
        if name in ranking:
            points += 1 / (60 + ranking.index(name) + 1)
    print(name, round(points, 4))
```

```output
remote 0.0164
errors 0.0164
leave 0.0323
```

"leave" was only second in both lists, and wins. Two independent searches consider it good, and that is worth more than a single first place.

## Why 60?

With a small number, first place would be worth much more than second. With 60 the differences are small, and agreement counts. The number comes from the paper in which the method was presented. It works well nearly everywhere, so you can use it without trying others.

## Places start at 1

`enumerate` starts counting at 0. For places that is wrong, and you can tell it where to start:

```python
print(list(enumerate(["a", "b"])))
print(list(enumerate(["a", "b"], start=1)))
```

```output
[(0, 'a'), (1, 'b')]
[(1, 'a'), (2, 'b')]
```

```predict
Q: Why not simply bring both scores to the range from 0 to 1, and add them?
- That is not possible >> It is. Many systems do it.
+ It works, but you need well-chosen weights and test questions for them >> With fusion by places, there is nothing to adjust. That makes it a good beginning, against which you can measure other methods.
- It would be slower >> The difference is too small to be noticed.
```

```build
=== task
Three things in `fuse` are wrong:

1. Places should start at 1.
2. If a chunk appears in several lists, its points must be **added up**, not overwritten.
3. Return the pairs sorted by points, highest first, and by id if they are equal.
=== starter
def fuse(rankings: list[list[str]], k: int = 60) -> list[tuple[str, float]]:
    scores = {}
    for ranking in rankings:
        for place, chunk_id in enumerate(ranking):
            scores[chunk_id] = 1 / (k + place)
    return list(scores.items())
=== lines
k: int = 60 :: 60 comes from the paper that introduced the method, and it has held up well. It is one of the few numbers you can copy without testing first.
for ranking in rankings :: Any number of lists. Later you can add a third, for example a rewritten question, and this function does not change.
enumerate(ranking) :: `enumerate` counts from 0. People count places from 1. This is the most common bug in programming, and it has a name: **off by one**.
scores[chunk_id] = :: A chunk found by both searches should earn from both. This line forgets the first when the second arrives.
return list(scores.items()) :: A dictionary keeps the order of insertion, not of score. Sort before you return, with a tie-breaker, as in step 8.
=== check
First place alone scores 1/61 :: abs(dict(fuse([["a"]]))["a"] - 1 / 61) < 1e-9 :: `enumerate(ranking, start=1)`
Appearing in both lists adds up :: abs(dict(fuse([["a"], ["a"]]))["a"] - 2 / 61) < 1e-9 :: `scores.get(chunk_id, 0) + ...`
Agreement beats one first place :: fuse([["x", "both"], ["y", "both"]])[0][0] == "both"
Ties are ordered by id :: [i for i, _ in fuse([["b"], ["a"]])] == ["a", "b"]
=== hint
Three fixes: `start=1`, add instead of overwrite, and `sorted(scores.items(), key=lambda p: (-p[1], p[0]))`.
=== solution
def fuse(rankings: list[list[str]], k: int = 60) -> list[tuple[str, float]]:
    scores = {}
    for ranking in rankings:
        for place, chunk_id in enumerate(ranking, start=1):
            scores[chunk_id] = scores.get(chunk_id, 0) + 1 / (k + place)
    return sorted(scores.items(), key=lambda pair: (-pair[1], pair[0]))
```

## What you have now

One list out of two searches. Any number of further lists can be added, for example for a question that has been rephrased.

Up to now nobody has really **read** the chunks. Both searches compare only numbers that were calculated beforehand. The next step does.

```play Watch the merge
look :: Watch the passage that is good in both lists.
text q = How soon do I report damaged equipment? :: Question
pick k = 60:60 (usual), 1:1 (first place wins) :: The constant k
===
from fusion import fuse
from vector_search import search
from keyword_search import keyword_search
from toolkit import chunks_of, embed
import view
cs = chunks_of()
a, b = [r["id"] for r in search(embed(q), cs, 5)], [r["id"] for r in keyword_search(q, cs, 5)]
out = fuse([a, b], k)
place = lambda l, i: l.index(i) + 1 if i in l else "–"
view.table(["Chunk", "Place by meaning", "Place by words", "Fused score"], [[i, place(a, i), place(b, i), f"{s:.4f}"] for i, s in out])
view.say("A small k makes first place worth much more than second. A large k rewards chunks that both lists agree on.")
```

```work Amara, data
"Why [[rrf|RRF]] and not a weighted sum of the scores?"
- "It's more accurate." >> Not always. With good labels, tuned weights can win. Do not claim what you did not measure.
+ "The scores have different scales. RRF needs no tuning, so it's our baseline." >> Correct and modest. If weights beat it on your evaluation, switch.
- "The library only supports RRF." >> It might, but that is not a reason, only a fact about the library.
```
