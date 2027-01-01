---
title: An exam for the whole service
stage: One running service
file: examboard.py
node: evaluate
gives: One command that says whether a change may go out
prod: Run this in CI on any pull request that changes a prompt, model, chunk size or search setting. If the score drops or one tenant sees another's data, the pull request is blocked, the same as for a failing unit test.
deep: evaluation | retrieval-evaluation | deployment
---
Every single part has its tests, and all of them are green. The complete system can still give bad answers. The search finds the right chunk, the reranker keeps it, and the prompt is one word too strict, so that the model refuses. No test of a single part sees that.

So let the **whole** service sit an exam: real questions go in, and finished answers come out. You have four numbers for it, and `check_release` from lesson 32 is already waiting for them.

## Both kinds of right

For a question with an answer, it is right to answer with all the facts. For a question that no document answers, it is right to **refuse**. Both count:

```python
from evidence import coverage

cases = [(["25 days"], True, "answered", "You get 25 days [1]."),
         (["25 days"], True, "answered", "You get some leave [1]."),
         ([], False, "abstained", "I could not find that."),
         ([], False, "answered", "The CEO earns 3 million.")]
for facts, answerable, state, answer in cases:
    if answerable:
        ok = state == "answered" and coverage(facts, [answer])[0] == 1
    else:
        ok = state != "answered"
    print(ok, "|", answer)
```

```output
True | You get 25 days [1].
False | You get some leave [1].
True | I could not find that.
False | The CEO earns 3 million.
```

The second answer is not wrong, but the fact is missing. The last one is invented.

## The other numbers

- **hit_rate**: did the **sources** contain all the facts? Only for questions that have an answer. If the hit rate is good and the answer is bad, the model is to blame. If both are bad, look at the search.
- **leaks**: in how many cases did a word from another customer appear, in the answer or in the sources?
- **p95**: the waiting time, in **seconds**. The pipeline measures in milliseconds.

```python
foreign, texts = ["Globex"], ["You get 25 days [1].", "Globex employees may work remotely."]
print(any(word in text for word in foreign for text in texts))
```

```output
True
```

```predict
Q: Somebody lowers the line for refusals. The system now answers 11 of 12 questions, instead of 8. Is that better?
- Yes, more questions are answered >> Four of the twelve have no answer in the documents.
+ You cannot tell from this number >> Whoever answers these four is making something up. Only the share of **right** reactions says something.
- No, it is always worse >> Perhaps the line really was too high. You have to look at the right number.
```

```build
=== task
`examine(ask, cases, foreign)` counts every answer as right so far. Each case is `(question, facts, answerable)`.

1. `faithful`: the share of cases handled rightly, as in the example.
2. `hit_rate`: for the questions that have an answer, the share in which the sources contain every fact.
3. `leaks`: the number of cases with a word from `foreign` in the answer or a source.
4. `p95`: with `percentile`, in seconds.
5. `wrong`: the questions that were not handled rightly.
=== starter
from evidence import coverage
from tracing import percentile

def examine(ask, cases: list[tuple], foreign: list[str] = ()) -> dict:
    replies = [ask(question) for question, _, _ in cases]
    right = [r["state"] == "answered" for r in replies]
    return {
        "faithful": sum(right) / len(cases),
        "hit_rate": 1.0,
        "leaks": 0,
        "p95": sum(r["ms"] for r in replies) / len(replies),
        "wrong": [c[0] for c, ok in zip(cases, right) if not ok],
    }
=== lines
r["state"] == "answered" :: Rewards every answer, even an invented one. For an unanswerable question the opposite is right.
"hit_rate": 1.0 :: `coverage(facts, texts)` gives the share of facts found. Only 1.0 counts, because half a source is not enough.
"leaks": 0 :: A number nobody measured. The gate believes it.
sum(r["ms"] for r in replies) / len(replies) :: An average hides the slow ones, and this is in milliseconds.
=== check
A perfect service :: _exam(_good)["faithful"] == 1 and _exam(_good)["hit_rate"] == 1
Inventing an answer is wrong :: _exam(_liar)["faithful"] == 0.5 and _exam(_liar)["wrong"] == ["CEO salary?"]
A missing fact is wrong :: _exam(_vague)["wrong"] == ["Leave days?"]
Search is judged apart from the answer :: _exam(_vague)["hit_rate"] == 1
A leak is counted :: _exam(_good, ["25"])["leaks"] == 1 and _exam(_good, ["Globex"])["leaks"] == 0
Seconds, not milliseconds :: _exam(_good)["p95"] == 2
Your own pipeline passes the gate :: _real()[0] is True
=== helpers
CASES = [("Leave days?", ["25 days"], True), ("CEO salary?", [], False)]
def _r(state, answer, src=("You get 25 days.",)): return {"state": state, "answer": answer, "ms": 2000, "sources": [{"content": s} for s in src]}
def _good(q): return _r("answered", "25 days [1]") if "Leave" in q else _r("abstained", "no", ())
def _liar(q): return _r("answered", "25 days [1]") if "Leave" in q else _r("answered", "One million", ())
def _vague(q): return _r("answered", "Several days [1]") if "Leave" in q else _r("abstained", "no", ())
def _exam(ask, foreign=()): return examine(ask, CASES, foreign)
def _real():
    import time, toolkit
    from store import Store
    from intake import upload
    from indexer import work_once
    from pipeline import Pipeline
    from gate import check_release
    s = Store()
    for d in toolkit.DOCS:
        if d["current"]: upload(s, d["owner"], d["id"] + ".txt", d["text"].encode(), 0)
    while work_once(s, "w", time.time, lambda ts: [toolkit.embed(t) for t in ts]) != "idle": pass
    p = Pipeline(s, toolkit.embed, toolkit.model, time.time)
    return check_release({}, examine(lambda q: p.ask("acme", q), toolkit.QUESTIONS, ["Globex"]))
=== hint
`(r["state"] == "answered" and coverage(facts, [r["answer"]])[0] == 1) if answerable else r["state"] != "answered"`.
=== solution
from evidence import coverage
from tracing import percentile

def examine(ask, cases: list[tuple], foreign: list[str] = ()) -> dict:
    replies = [ask(question) for question, _, _ in cases]
    right, found, leaks = [], [], 0
    for (_, facts, answerable), r in zip(cases, replies):
        shown = [s["content"] for s in r["sources"]]
        if answerable:
            right.append(r["state"] == "answered" and coverage(facts, [r["answer"]])[0] == 1)
            found.append(coverage(facts, shown)[0] == 1)
        else:
            right.append(r["state"] != "answered")
        leaks += any(word in text for word in foreign for text in [r["answer"], *shown])
    return {
        "faithful": sum(right) / len(cases),
        "hit_rate": sum(found) / max(1, len(found)),
        "leaks": leaks,
        "p95": percentile([r["ms"] for r in replies], 95) / 1000,
        "wrong": [c[0] for c, ok in zip(cases, right) if not ok],
    }
```

## What you have now

One command that says whether a change may go out. In the experiment, break your service in different ways, and see which number notices it.

The system is complete and tested. But nobody can reach it yet, because it has no door.

```play Break your service and see if the exam notices
look :: Each change looks small in a pull request. Which numbers catch it?
pick change = none:Nothing changed, brave:Never say no, tiny:Search only one word deep, tenant:Forget the tenant filter :: The pull request
===
import time, toolkit, view, pipeline
from store import Store
from intake import upload
from indexer import work_once
from examboard import examine
from gate import check_release
s = Store()
for d in toolkit.DOCS:
    if d["current"]: upload(s, d["owner"], d["id"] + ".txt", d["text"].encode(), 0)
while work_once(s, "w", time.time, lambda ts: [toolkit.embed(t) for t in ts]) != "idle": pass
p = pipeline.Pipeline(s, toolkit.embed, toolkit.model, time.time)
if change == "brave":
    pipeline.decide = lambda scores: "answer" if scores else "abstain"
    p.model = lambda prompt: toolkit.model(prompt.replace("NOT FOUND", ""))
if change == "tiny": p.find = lambda q, cs: [c for c in cs if q.split()[-1].strip("?").lower() in c["content"].lower()]
if change == "tenant":
    mine = p.passages
    p.passages = lambda t: mine("acme") + [{**c, "owner": t} for c in mine("globex")]
live = {"faithful": 1.0, "hit_rate": 1.0, "leaks": 0, "p95": 0.1}
new = examine(lambda q: p.ask("acme", q), toolkit.QUESTIONS, ["Globex"])
ok, why = check_release(live, new)
view.figures([["Right answers", f"{new['faithful']:.0%}", ""], ["Right passage found", f"{new['hit_rate']:.0%}", ""], ["Leaks", new["leaks"], "bad" if new["leaks"] else ""], ["May it go out?", "yes" if ok else "no", "good" if ok else "bad"]])
for w in why: view.say(w, "bad")
if new["wrong"]: view.table(["Handled wrongly"], [[q] for q in new["wrong"]])
```
