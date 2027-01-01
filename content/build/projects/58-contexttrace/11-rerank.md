---
title: Rerank: read the shortlist properly
stage: Make it searchable
file: rerank.py
node: rerank
gives: The best chunk moves to first place
prod: For this step teams use Cohere Rerank, Voyage or a small model on their own GPU. It adds 50 to 300 ms. It's often the change that improves the answers most.
deep: hybrid-and-reranking#What a reranker sees that an embedder cannot | hybrid-and-reranking#Budget the milliseconds | transformers#The problem attention solves
---
Imagine you are hiring somebody. You get 500 applications. You skim all of them quickly and put 8 on a small pile. Those you read carefully. Reading all 500 carefully would take too long, and deciding by skimming alone would be careless.

Search works in the same way. The vectors of the chunks were calculated long before anybody asked the question. They are a summary, made without knowing what it would be needed for. A [[reranker]] reads the question and a chunk **together**, and judges whether the one answers the other. That is much more exact, and much too slow for a million chunks. For eight, it is just right.

```python
from toolkit import read_pair

question = "Who approves an urgent release?"
for text in ["The engineering team deploys production updates every Thursday.",
             "Emergency deployments require approval from the engineering lead."]:
    print(round(read_pair(question, text), 2), "|", text)
```

```output
0.33 | The engineering team deploys production updates every Thursday.
0.67 | Emergency deployments require approval from the engineering lead.
```

Both are about releases. Only the second says who approves.

## What if the reranker is down?

It is a further service, and each service fails some day. Without it, the results are a little worse. That is no reason to have no search at all. So catch the error, and return the original order. This behaviour is called [[graceful-degradation]].

But do not do it secretly. Mark the results, so that somebody notices:

```python
def reader(question, text):
    raise TimeoutError

candidates = [{"id": "a"}, {"id": "b"}]
try:
    results = [{**c, "score": reader("?", c["id"]), "reranked": True} for c in candidates]
except Exception:
    results = [{**c, "score": 1.0, "reranked": False} for c in candidates]
print(results)
```

```output
[{'id': 'a', 'score': 1.0, 'reranked': False}, {'id': 'b', 'score': 1.0, 'reranked': False}]
```

```predict
Q: The reranker reads 8 candidates. The right chunk was at place 12 in the search. What happens?
- The reranker finds it anyway >> It sees only what you give it.
+ It is lost >> The reranker can only improve the order. What the first search did not find, it cannot bring back. So this number should not be too small.
- The search is repeated >> Nobody does that by itself.
```

```build
=== task
`rerank` calculates a score for each candidate, but keeps the old order.

1. Sort by score, highest first, and return the best `k`. For equal scores, keep the original order (Python's `sorted` does this by itself).
2. If the `reader` raises an exception, return the first `k` candidates with `score` 1.0 and `reranked` set to `False`.
=== starter
from toolkit import read_pair

def rerank(question: str, candidates: list[dict], k: int = 3, reader=read_pair) -> list[dict]:
    scored = []
    for c in candidates:
        scored.append({**c, "score": reader(question, c["content"]), "reranked": True})
    return scored[:k]
=== lines
reader=read_pair :: The stand-in here counts how much of the question the text covers. In production this is a **cross-encoder**: a small transformer that takes both texts at once, so every word of the question can look at every word of the chunk.
for c in candidates :: One model run per pair. For 50 candidates that is 50 runs, for a million chunks it is impossible. Hence the pattern: cheap search over everything, careful reading of a few. It is called **two-stage retrieval**.
"score": reader :: This score replaces the search score. It is also easier to interpret, which makes it the right one for deciding whether to answer at all.
return scored[:k] :: A reranker is one more service that can be down. Without it your results are a little worse. Without error handling there are no results. Falling back to a simpler result is **graceful degradation**.
=== check
Best pair first :: rerank("urgent release approval", _c(), 1)[0]["id"] == "right" :: Sort by score, highest first.
Keeps k :: len(rerank("release", _c(), 2)) == 2
Equal scores keep the search order :: [r["id"] for r in rerank("zzz", _c(), 3)] == ["wrong", "right", "other"] :: Python's `sorted` keeps equal items in order, if the key is the score alone.
A broken reranker does not break search :: [r["id"] for r in rerank("x", _c(), 2, reader=_down)] == ["wrong", "right"] :: Put the scoring in `try` and return the first k in `except`.
And says that it was skipped :: rerank("x", _c(), 1, reader=_down)[0].get("reranked") is False
=== helpers
def _c():
    return [{"id": "wrong", "content": "The canteen opens at noon."}, {"id": "right", "content": "Emergency deployments require approval from the engineering lead."}, {"id": "other", "content": "Bring a jacket."}]
def _down(q, t):
    raise TimeoutError("reranker did not reply")
=== hint
`return sorted(scored, key=lambda r: -r["score"])[:k]` for the good path. In `except Exception`, return `[{**c, "score": 1.0, "reranked": False} for c in candidates[:k]]`.
=== solution
from toolkit import read_pair

def rerank(question: str, candidates: list[dict], k: int = 3, reader=read_pair) -> list[dict]:
    try:
        scored = [{**c, "score": reader(question, c["content"]), "reranked": True} for c in candidates]
    except Exception:  # log it: a silent fallback can hide for months
        return [{**c, "score": 1.0, "reranked": False} for c in candidates[:k]]
    return sorted(scored, key=lambda r: -r["score"])[:k]
```

## What you have now

A search in three steps: two quick searches over everything, one combined list, and a careful look at the best. This is how professional search works, and the last step often brings the greatest improvement.

The third stage is finished. If you want to take a break, this is a good moment. Next, your system learns to process new documents by itself.

```play Before and after
look :: Look for a passage that jumps up. Search only compared words, the reranker read it.
text q = Who approves an urgent release? :: Question
pick pool = 8:8, 4:4, 2:2 :: Candidates to read
===
from rerank import rerank
from fusion import fuse
from vector_search import search
from keyword_search import keyword_search
from toolkit import chunks_of, embed
import view
cs = [c for c in chunks_of() if c["owner"] == "acme" and c["current"]]
by = {c["id"]: c for c in cs}
found = [by[i] for i, _ in fuse([[r["id"] for r in search(embed(q), cs, 8)], [r["id"] for r in keyword_search(q, cs, 8)]])][:pool]
short = lambda r: r["content"].replace("\n", ": ")[:58] + "…"
view.chunks([short(r) for r in found[:3]], "Order from search")
view.bars([(short(r), r["score"]) for r in rerank(q, found, 3)], "After reading each pair")
view.say(f"{len(found)} pairs read. At about 20 ms a pair without batching, that adds {len(found) * 20} ms.")
```

```work Ines, on call
"The [[reranker]] was down for an hour and nobody noticed. Good or bad?"
- "Good, the fallback worked." >> Half right. Answers were worse for an hour and you learned it by accident.
- "Bad, it should have failed." >> Then search would have been down for an hour. Worse answers beat none here.
+ "Good for users, bad for us. We should alert on `reranked: false`." >> The [[graceful-degradation|fallback]] protects the user, the alert protects you.
```
