---
title: Crash, and carry on
stage: The parts that do the work
file: checkpoints.py
gives: A night's work that never starts again from zero
prod: Temporal, Airflow and Step Functions sell this. They call it [[durable-execution]]. The rule stays the same everywhere: every step must be safe to run twice.
deep: orchestration#Durable execution: the rules | reliability#Do it once
---
At 3 am, after 6,000 documents, the server restarts. Beginning again costs hours and money. So write down each finished step, a [[checkpoint]], and skip it next time.

```build
=== task
Run the steps in order. Each is `(name, function)` and gets the result of the one before. `done` is a dictionary that survives crashes: use `(doc_id, name)` as key. Skip steps that are done and use their stored result.
=== starter
def run_steps(doc_id: str, value, steps: list, done: dict):
    for name, fn in steps:
        done[doc_id] = True
        value = fn(value)
    return value
=== lines
done[doc_id] = True :: Two mistakes. It marks the **document**, not the step. And it marks it **before** the work. If the step crashes, everybody believes it is finished, and the document is lost without any error.
value = fn(value) :: This may run twice: if the crash comes after the work and before the note. So reading twice is fine. *Paying* twice is not. Such steps need an [[idempotency]] key.
=== check
Runs in order :: run_steps("d", 1, [("a", lambda x: x + 1), ("b", lambda x: x * 10)], {}) == 20
Carries on after a crash :: _crash() == (["a", "b", "b", "c"], "abc")
Documents are apart :: _two() == [2, 3]
=== helpers
def _crash():
    log, bad, done = [], [True], {}
    def step(n):
        def f(v):
            log.append(n)
            if n == "b" and bad[0]: bad[0] = False; raise RuntimeError("power cut")
            return v + n
        return n, f
    s = [step(n) for n in "abc"]
    try: run_steps("d", "", s, done)
    except RuntimeError: pass
    return log, run_steps("d", "", s, done)
def _two():
    d = {}; s = [("a", lambda x: x + 1)]; return [run_steps("x", 1, s, d), run_steps("y", 2, s, d)]
=== hint
`if (doc_id, name) not in done: done[doc_id, name] = fn(value)`, then `value = done[doc_id, name]`. The right order comes for free.
=== solution
def run_steps(doc_id: str, value, steps: list, done: dict):
    for name, fn in steps:
        if (doc_id, name) not in done:
            done[doc_id, name] = fn(value)
        value = done[doc_id, name]
    return value
```

In the check, `log` is evaluated after the second run, so you see both nights: a, b (crash), b, c. Step a ran once.
