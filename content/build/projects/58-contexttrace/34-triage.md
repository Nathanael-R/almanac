---
title: Error analysis: decide what to fix next
stage: Ship it and keep it healthy
file: triage.py
node: release
gives: Every failure tells you which part to improve
prod: Set aside an hour a week to read answers that went wrong, and write down why: bad search, bad chunk, unclear prompt, broken tool. Otherwise you can spend months debating which model to use while the real problem is in search.
deep: rag#When an answer is wrong | datasets#From raw logs to a training file | fine-tuning#Should you? | distillation-and-preferences#A cascade in production | the-job#The life of one feature | career#Tell a project in two minutes
---
It is Monday morning, and there are 30 bad answers from last week. A colleague says: "We need a better model." That is what nearly everybody says first, and it is usually wrong. A better model does not help if the document is missing, or if the search has not found it.

Your traces know better. In each case the chain broke at **one** particular place. Go through it from the front, and stop at the first break. Whatever came after it never had a chance.

| Question, in this order | If not, the cause is |
|---|---|
| Is there a document with the answer? | `missing_document` |
| Did the search find it? | `retrieval` |
| Was it among the best that went to the model? | `ranking` |
| Did the system answer at all? | `refused` |
| Then the model had everything, and was wrong | `generation` |

```python
trace = {"right": "h#3", "found": ["h#1", "h#3"], "kept": ["h#1"]}
print("found by search:", trace["right"] in trace["found"])
print("sent to the model:", trace["right"] in trace["kept"])
```

```output
found by search: True
sent to the model: False
```

Here the right chunk was found and then sorted out. A new model would change nothing. The reranker needs attention.

Somebody has to look up by hand which chunk would have been right. For 30 cases, that takes about an hour. No other hour teaches you so much about your system.

## Count the causes

```python
from collections import Counter

causes = Counter(["retrieval", "generation", "retrieval", "ranking"])
print(sorted(causes.items(), key=lambda pair: (-pair[1], pair[0])))
```

```output
[('retrieval', 2), ('generation', 1), ('ranking', 1)]
```

The most frequent cause is your plan for the week. This is [[error-analysis]].

```predict
Q: The right passage was never found, and the answer was wrong. Would a more powerful model help?
- Yes, it knows more >> It might guess better, from memory and without a source. That is exactly what you do not want.
+ No, it never saw the passage >> The best reader cannot read a page that nobody has given them.
- Only after special training >> Training teaches a style. It is a poor way to teach facts that change next month.
```

```build
=== task
1. `diagnose(t)` returns `"ok"` if `t["correct"]` is true. Otherwise it returns the first cause, in the order of the table. `t["right"]` is `None` if no document has the answer.
2. `priorities(traces)` counts the causes of all failures, without `"ok"`, as a list of pairs. The most frequent comes first, and equal ones are sorted by name.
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

## What you have now

A method instead of a feeling. Each of these failures also becomes a new test question for stage 6, so it cannot return unnoticed. Your system gets better with each mistake, and this cycle is called a [[data-flywheel]].

Take a moment. You have written 34 parts, and each does one thing well. In the last stage they become **one** program: a service with a database, a worker and a web page.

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
