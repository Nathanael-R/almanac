---
title: Decide what to fix next
stage: Ship it and keep it healthy
file: triage.py
node: release
gives: Every failure tells you which part to improve
prod: Strong AI teams spend one focused hour every week reading real failed traces in Langfuse, Braintrust, or Postgres and tagging root causes: retrieval miss, bad chunk, prompt gap, or tool error. Teams that skip error triage spend months arguing over which frontier model to swap in while the same retrieval bug persists.
deep: rag#When an answer is wrong | datasets#From raw logs to a training file | fine-tuning#Should you? | distillation-and-preferences#A cascade in production | the-job#The life of one feature | career#Tell a project in two minutes
---
It is live. People press thumbs down. Do you need a better model, a new prompt, [[fine-tuning]]? The answer is in your traces, because each failure broke at *one* place. Sorting failures by cause is [[error-analysis]], and it is the habit that separates people who improve systems from people who change them.

```predict
Q: The right passage was never found, and the answer was wrong. Would a stronger model help?
- Yes, stronger models know more >> It might guess better, from memory, without a source. You do not want that here.
+ No, it never saw the passage >> Search comes first. The best reader cannot read a page nobody gave them.
- Only after fine-tuning >> Fine-tuning teaches style and habits. It is a poor way to teach facts that change next month.
```

```build
=== task
`diagnose` returns the **first** thing that broke: `"missing_document"`, `"retrieval"`, `"ranking"`, `"refused"`, `"generation"` or `"ok"`. Then `priorities` counts the causes of all failures, largest first, ties by name.
=== starter
def diagnose(t: dict) -> str:
    """t: right (id of the right chunk or None), found (ids from search), kept (ids sent to the model),
    abstained (bool), correct (bool)"""
    return "ok" if t["correct"] else "generation"

def priorities(traces: list[dict]) -> list[tuple[str, int]]:
    return []
=== lines
"generation" :: "The model is bad" is the first guess of most people, and usually wrong. Go through the pipeline in order and stop at the first break. Everything after it had no chance.
right (id :: Somebody has to look up where the answer really is. Thirty failures take about an hour. No other hour teaches you as much about your system.
def priorities :: Now the plan writes itself. `missing_document`: ask the owner for it. `retrieval`: chunks, keywords, rewriting. `ranking`: reranker, top-k. `refused`: threshold. `generation`: prompt, then model, then fine-tuning. Each failure also becomes a new test question, so it cannot come back unnoticed. That loop is a **data flywheel**.
=== check
Correct is ok :: diagnose(_t()) == "ok"
No document has it :: diagnose(_t(right=None, correct=False)) == "missing_document"
Never found :: diagnose(_t(found=["x"], kept=["x"], correct=False)) == "retrieval"
Found but cut :: diagnose(_t(found=["x", "a"], kept=["x"], correct=False)) == "ranking"
Had it, said nothing :: diagnose(_t(abstained=True, correct=False)) == "refused"
Had it, got it wrong :: diagnose(_t(correct=False)) == "generation"
A right refusal is ok :: diagnose(_t(right=None, abstained=True, correct=True)) == "ok"
Largest cause first :: priorities([_t(correct=False), _t(found=[], kept=[], correct=False), _t(found=[], kept=[], correct=False), _t()]) == [("retrieval", 2), ("generation", 1)]
=== helpers
def _t(**k):
    return {"right": "a", "found": ["a", "b"], "kept": ["a"], "abstained": False, "correct": True, **k}
=== hint
A row of `if … return` in the order of the pipeline. `collections.Counter` counts, and `sorted(..., key=lambda p: (-p[1], p[0]))` orders.
=== solution
from collections import Counter

def diagnose(t: dict) -> str:
    """t: right (id of the right chunk or None), found (ids from search), kept (ids sent to the model),
    abstained (bool), correct (bool)"""
    if t["correct"]:
        return "ok"
    if t["right"] is None:
        return "missing_document"
    if t["right"] not in t["found"]:
        return "retrieval"
    if t["right"] not in t["kept"]:
        return "ranking"
    if t["abstained"]:
        return "refused"
    return "generation"

def priorities(traces: list[dict]) -> list[tuple[str, int]]:
    causes = Counter(cause for cause in map(diagnose, traces) if cause != "ok")
    return sorted(causes.items(), key=lambda pair: (-pair[1], pair[0]))
```

```play A week of thumbs down
look :: The most frequent cause decides next week. Is it really the model?
pick week = docs:Many questions about new products, search:After a new chunk size, rank:After fewer kept chunks, gen:After a prompt change :: The week
===
docs, search, rank, gen = {"docs": (9, 6, 3, 2), "search": (2, 14, 3, 1), "rank": (2, 3, 12, 2), "gen": (3, 2, 1, 11)}[week]
from triage import priorities
import view
base = {"right": "a", "found": ["a"], "kept": ["a"], "abstained": False, "correct": False}
ts = [{**base, "right": None}] * docs + [{**base, "found": [], "kept": []}] * search + [{**base, "found": ["b", "a"], "kept": ["b"]}] * rank + [base] * gen
p = priorities(ts)
if p:
    view.bars([(c.replace("_", " "), n, str(n), "bad" if i == 0 else "") for i, (c, n) in enumerate(p)], top=p[0][1])
    view.say({"missing_document": "Next: find out who owns the missing document. No engineering needed.", "retrieval": "Next: read the failed questions beside your chunks. Try rewriting the question, or different chunks.", "ranking": "Next: raise the number of kept chunks, or improve the reranker.", "refused": "Next: choose the abstention threshold again.", "generation": "Next: the prompt. Then a stronger model. Fine-tuning comes last."}[p[0][0]], "good")
else:
    view.say("No causes counted yet.")
```

```work Sade, interviewing you
"Tell me about a project you built. What went wrong?"
- "I built a RAG system with embeddings, pgvector and an LLM." >> So did everyone in the waiting room. Sade learned the names of three tools.
+ "It invented answers about parental leave. I labelled questions, chose an abstention threshold, and made-up answers on my test set went from four to none." >> Problem, action, measurement. Use your own numbers. You have them now.
- "Nothing really went wrong." >> Then either it was very small, or you were not looking.
```
