---
title: Merge two lists that disagree
stage: Make it searchable
file: fusion.py
node: search
gives: One ranking from two kinds of search
prod: Called RRF in Elasticsearch, Qdrant and Azure AI Search. It needs no training and no tuning, which is why it is everywhere.
deep: hybrid-and-reranking#Combine by rank, not by score | hybrid-and-reranking#Two ways to fuse | advanced-retrieval#Fix the question
---
Vector search says 0.83. BM25 says 7.4. You cannot add those: one stops at 1, the other has no limit. So ignore the scores and use the **places**. This is [[rrf|reciprocal rank fusion]], and using both searches is called [[hybrid-search|hybrid search]].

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

```build
=== task
Give every id `1 / (k + place)` for each list it appears in, add them up, and return `(id, score)` pairs, best first. Places start at 1.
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

```work Amara, data
"Why [[rrf|RRF]] and not a weighted sum of the scores?"
- "It's more accurate." >> Not always. With good labels, tuned weights can win. Do not claim what you did not measure.
+ "The scores have different scales. RRF needs no tuning, so it's our baseline." >> Correct and modest. If weights beat it on your evaluation, switch.
- "The library only supports RRF." >> It might, but that is not a reason, only a fact about the library.
```
