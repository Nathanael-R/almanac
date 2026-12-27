---
title: Read the shortlist properly
stage: Make it searchable
file: rerank.py
node: rerank
gives: The best chunk moves to first place
prod: Teams typically plug in Cohere Rerank, Voyage, or a compact self-hosted cross-encoder on a GPU for this stage. Adding a reranker usually costs 50 to 300 ms of latency and delivers the single biggest jump in answer accuracy across the whole RAG stack.
deep: hybrid-and-reranking#What a reranker sees that an embedder cannot | hybrid-and-reranking#Budget the milliseconds | transformers#The problem attention solves
---
First-stage search has a built-in blind spot: each chunk was turned into an embedding long before anyone knew what question would be asked, so retrieval can only compare compressed summaries. For a question like "Who approves an urgent release?", keyword and vector search might pull eight vaguely related deployment passages without spotting which exact line names the approver.

A [[reranker]] closes that gap by reading the question and each candidate passage side by side, scoring whether the text actually answers the ask. Because reading pairs one by one is far too slow for a million chunks, we run it only on the top shortlist, and wrap it in a fallback so a reranker outage degrades ranking slightly instead of taking search down.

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

```build
=== task
Score each candidate with `read_pair(question, content)`, sort, and keep `k`. If the reranker fails, return the first `k` in their original order with `score` 1.0 and `reranked` False.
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

```work Ines, on call
"The [[reranker]] was down for an hour and nobody noticed. Good or bad?"
- "Good, the fallback worked." >> Half right. Answers were worse for an hour and you learned it by accident.
- "Bad, it should have failed." >> Then search would have been down for an hour. Worse answers beat none here.
+ "Good for users, bad for us. We should alert on `reranked: false`." >> The [[graceful-degradation|fallback]] protects the user, the alert protects you.
```
