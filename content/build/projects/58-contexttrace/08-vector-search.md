---
title: Find the nearest chunks
stage: Make it searchable
file: vector_search.py
node: search
gives: A question finds its chunks, best first
prod: You can compare against a few hundred thousand vectors one by one and be fine. Beyond that, use an HNSW index. It's much faster and misses the odd result.
deep: vector-databases#Exact search first | vector-databases#HNSW, with your hands | vector-databases#Sizing before you buy | maths-you-use#Matrices: many comparisons at once
repo: chunking.py
probe: def retrieve_chunks :: Your `retrieve_chunks` does this in SQL. It returns text only, so a caller cannot see how good the match was.
---
Search is now simple: embed the question, compare it with every chunk, keep the best few. How many you keep is called [[top-k]].

```play Ask your documents
look :: Ask in words the handbook does not use.
text q = Can I work from my house? :: Question
pick k = 3:3, 1:1, 8:8 :: Passages
===
from vector_search import search
from toolkit import chunks_of, embed
import view
found = search(embed(q), chunks_of(), k)
view.bars([(r["content"].replace("\n", ": ")[:62] + "…", r.get("score", 0)) for r in found])
view.say(f"The model would read these {len(found)}. Look at the last one: is it helping, or is it noise?")
```

Now ask something the documents cannot answer, such as the salary of the CEO. **Search always returns something.** Nearest is not the same as near. That is why you need the score, and why step 17 exists.

```build
=== task
Return the `k` best chunks as copies with a `score`. Leave out chunks made by a **different embedding model** (`model` differs from the one asked for). Equal scores are ordered by `id`.
=== starter
from similarity import cosine_similarity

def search(vector: list[float], chunks: list[dict], k: int = 3, model: str = "toy-embedding-v1") -> list[dict]:
    scored = []
    for c in chunks:
        scored.append((cosine_similarity(vector, c["vector"]), c))
    scored.sort(reverse=True)
    return [c for _, c in scored[:k]]
=== lines
for c in chunks :: This looks at every chunk: **exact search**. It is always right, and for up to roughly a hundred thousand chunks it is fast enough in Postgres. Past that you add an **HNSW** index, which skips most comparisons and sometimes misses a good one.
scored.sort(reverse=True) :: Two chunks with the same score make Python compare the dictionaries, which crashes. In Postgres it does not crash, it picks *some* order, different from run to run. Then your evaluation wobbles for no reason. Always name a **tie-breaker**.
scored[:k] :: More chunks mean a better chance the answer is in there, and also more noise, more tokens and a slower reply. Start at 3 to 5 and let your evaluation decide later.
return [c for :: The score is thrown away here. Keep it: abstention, debugging and evaluation all need it.
=== check
Best first, k of them :: [r["id"] for r in search([1, 0], _data(), 2)] == ["a", "b"]
Each result has a score :: search([1, 0], _data(), 1)[0]["score"] > 0.99 :: Return `{**c, "score": score}`.
Equal scores are ordered by id :: [r["id"] for r in search([1, 0], _ties(), 2)] == ["x", "y"] :: Sort with `key=lambda r: (-r["score"], r["id"])`.
Skips other embedding models :: "old" not in [r["id"] for r in search([1, 0], _data(), 9)] :: `c.get("model", model) != model`: chunks without the field count as current.
Does not change your chunks :: (lambda d: (search([1, 0], d, 1), "score" not in d[0])[1])(_data())
=== helpers
def _data():
    return [{"id": "a", "vector": [1, 0]}, {"id": "b", "vector": [1, 1]}, {"id": "c", "vector": [0, 1]}, {"id": "old", "vector": [1, 0], "model": "older"}]
def _ties():
    return [{"id": "y", "vector": [1, 0]}, {"id": "x", "vector": [1, 0]}]
=== hint
Build a list of `{**c, "score": ...}` for chunks whose model matches, sort it with a key, slice it.
=== solution
from similarity import cosine_similarity

def search(vector: list[float], chunks: list[dict], k: int = 3, model: str = "toy-embedding-v1") -> list[dict]:
    scored = [
        {**c, "score": cosine_similarity(vector, c["vector"])}
        for c in chunks if c.get("model", model) == model
    ]
    scored.sort(key=lambda r: (-r["score"], r["id"]))
    return scored[:k]
```

```work Marta, database admin
"You're doing a [[full-scan|sequential scan]] on the chunks table. Shouldn't there be an [[hnsw|HNSW]] index?"
- "Yes, always." >> The index costs memory and build time, and it can miss results. At a few thousand chunks you pay that for nothing.
+ "At 4,000 chunks it's 6 ms and exact. We'll add one when it hurts." >> A number, a reason and a trigger for changing your mind.
- "Vector search doesn't use indexes." >> It does, and one day you will want it.
```
