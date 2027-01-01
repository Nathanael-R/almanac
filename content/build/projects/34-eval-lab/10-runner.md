---
title: Run every test case, even when some crash
stage: The parts that do the work
file: runner.py
gives: A complete table of results, even when some calls fail
prod: Save what the model said on every eval run. You'll change your grader many times, and you can re-grade saved answers for free. Running the model again costs money, and the answers will come out a little different.
deep: evaluation#One afternoon, from nothing to a first evaluation | evaluation#Record enough to repeat it
---
You have changed the prompt of your assistant. Is it better now? You try three questions, and it looks good. A colleague tries three others, and it does not. To end this, you need a fixed list of questions with known answers, and a program that asks them all.

## Three parts of an evaluation

- The **cases**: an input, the expected answer, and some tags.
- The **task**: the system you test. Here it is a function from a question to an answer.
- The **grader**: a function that decides whether an answer is right.

```python
from questions import CASES, version_b

case = CASES[0]
print(case)
print(version_b(case["input"]))
```

```output
{'id': 'c0', 'input': 'What is 17 + 25?', 'expected': '42', 'tags': ['maths']}
42
```

The **runner** connects the three. For every case it calls the task, asks the grader, and writes down the result.

## Two things that happen in real life

**Something crashes.** At case 87 of 200, the network fails. If your program stops there, 86 paid results are lost. So catch the error, write it down, and go on:

```python
from questions import CASES, version_broken

for case in CASES[:2]:
    try:
        print(case["id"], version_broken(case["input"]))
    except Exception as e:
        print(case["id"], f"{type(e).__name__}: {e}")
```

```output
c0 42
c1 TimeoutError: no answer
```

A crash counts as **not passed**. If you left it out, a system that crashes at every hard question would look excellent.

**The same question passes on Monday and fails on Tuesday.** Models are not always consistent. Such a case is called **flaky**. If you ask each question several times and note the share that passed, you see which ones are shaky:

```python
results = [True, False, True, True]
good = 0
for r in results:
    good += r
print(good, good / len(results))
```

```output
3 0.75
```

```predict
Q: A system answers 50 questions correctly and crashes at the other 50. What should the result be?
- 100%, all its answers were right >> Its users got no answer half of the time.
+ 50%, with a note that 50 crashed >> For users, no answer is not a right answer. And the errors tell you what to repair.
- No result, the run is not valid >> The run is very useful. It has found a serious problem.
```

```build
=== task
`run_cases(cases, task, grade, repeats)` returns a dictionary for each case with `id`, `tags`, `output`, `passed` and `error`.

1. Run each case `repeats` times, and set `passed` to the share that passed.
2. If the task raises an exception, that try has not passed. Store `Name: message` in `error`, and go on. `output` stays `None` if there was never an answer.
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

## What you have now

A complete table, whatever happens on the way. Always save the answers too, not only the marks. If you improve the grader later, you can mark the old answers again for free.

Marking sounds easy: is the answer right? The next lesson shows how much can go wrong there.
