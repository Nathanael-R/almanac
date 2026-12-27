---
title: Run all cases, whatever happens
stage: The parts that do the work
file: runner.py
gives: A complete table of results, even when some calls fail
prod: Save what the model said on every eval run. You'll change your grader many times, and you can re-grade saved answers for free. Running the model again costs money, and the answers will come out a little different.
deep: evaluation#One afternoon, from nothing to a first evaluation | evaluation#Record enough to repeat it
---
Every [[eval]] is made of three plain pieces: a list of **cases** (inputs and expected answers), the **task** (your prompt or AI system), and a **grader** that decides whether each output passed. The runner is the harness that loops through every case, calls your system, scores the result, and hands back a structured table you can analyse.

Two real-world headaches show up the moment you run more than five cases. First, if case 87 out of 200 hits a timeout, your runner must catch the exception, record it as a failed case with its error message, and keep going. Never throw away the first 86 results. Second, because language models vary from call to call, repeating each case several times exposes flaky questions that pass on Monday and fail on Tuesday.

```build
=== task
For every case return `id`, `tags`, `output`, `passed` and `error`. If the task raises, `output` is `None`, `passed` is `False` and `error` holds the name and message. With `repeats`, run each case several times: `passed` is then the share that passed.
=== starter
def run_cases(cases: list[dict], task, grade, repeats: int = 1) -> list[dict]:
    results = []
    for c in cases:
        output = task(c["input"])
        results.append({"id": c["id"], "tags": c["tags"], "output": output, "passed": grade(output, c["expected"]), "error": None})
    return results
=== lines
output = task(c["input"]) :: One exception and 86 finished results are gone. Catch it, note it, go on. A failure counts as **not passed**. Leaving failures out would make a broken system look better than a slow one.
"passed": grade( :: The same question can pass on Monday and fail on Tuesday. A case that passes 3 of 5 times is called **flaky**. Repeating shows you which ones are.
=== check
Runs them all :: len(run_cases(CASES, version_b, _eq)) == 12
Survives a crash :: [r["error"] for r in run_cases(CASES, version_broken, _eq)][1] == "TimeoutError: no answer"
A crash is not a pass :: run_cases(CASES, version_broken, _eq)[1]["passed"] == False and run_cases(CASES, version_broken, _eq)[1]["output"] is None
Repeats show flakiness :: run_cases(CASES[:1], _flaky(), _eq, repeats=4)[0]["passed"] == 0.5
=== helpers
from questions import CASES, version_b, version_broken
import itertools
def _eq(o, e): return o == e
def _flaky():
    it = itertools.cycle(["42", "41"])
    return lambda q: next(it)
=== hint
An inner loop of `repeats`, with `try` and `except Exception as e: error = f"{type(e).__name__}: {e}"`. Finally `passed = good / repeats`. 0.0 equals `False` in Python.
=== solution
def run_cases(cases: list[dict], task, grade, repeats: int = 1) -> list[dict]:
    results = []
    for c in cases:
        output, error, good = None, None, 0
        for _ in range(repeats):
            try:
                output = task(c["input"])
                good += bool(grade(output, c["expected"]))
            except Exception as e:
                error = f"{type(e).__name__}: {e}"
        results.append({"id": c["id"], "tags": c["tags"], "output": output, "passed": good / repeats, "error": error})
    return results
```
