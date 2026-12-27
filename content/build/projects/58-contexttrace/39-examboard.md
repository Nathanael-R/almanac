---
title: Let the whole service sit an exam
stage: One running service
file: examboard.py
node: evaluate
gives: One command that says whether a change may go out
prod: Wire this exam straight into CI so every pull request that touches a prompt, model version, chunking rule, or search parameter has to pass it, treating a quality drop or tenant leak with the same red merge-block as a broken unit test.
deep: evaluation | retrieval-evaluation | deployment
---
Unit tests prove that each helper function behaves in isolation, yet a pipeline full of green unit tests can still ship awful answers: a prompt tweak might make the model hallucinate on unanswerable questions, or a filter bug might leak Globex's handbook into an Acme reply.

This exam board puts the *entire* assembled service through a real test set end to end. For every question, it checks four signals that `check_release` already knows how to gate: whether answerable questions contain every required fact *and* unanswerable ones abstain (`faithful`), whether retrieval found the facts (`hit_rate`), whether any forbidden foreign tenant words slipped into answers or sources (`leaks`), and the p95 latency in seconds.

```predict
Q: Someone lowers the abstention threshold. The exam now answers 11 of 12 questions instead of 8. Is that better?
- Yes, more questions are answered >> Four of the twelve have no answer in the documents. Whoever answers those is making things up.
+ Impossible to say from that number >> Saying "I don't know" to an unanswerable question is a **right** answer. The exam must count both kinds.
```

```build
=== task
`examine(ask, cases, foreign)` asks every `(question, facts, answerable)`. `ask` returns what your pipeline returns. **faithful**: the share of cases handled rightly, meaning answered with every fact, or not answered when unanswerable. **hit_rate**: of the answerable cases, the share where the sources hold every fact. **leaks**: how many cases show a word from `foreign` in the answer or the sources. **p95**: in seconds. Also `wrong`: the questions that were not handled rightly.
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
