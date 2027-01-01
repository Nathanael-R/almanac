---
title: Checkpoints: crash, and carry on
stage: The parts that do the work
file: checkpoints.py
gives: A night's work that never starts again from zero
prod: Temporal, Airflow and Step Functions do this for you, and call it [[durable-execution]]. You still have to make sure each step is safe to run twice.
deep: orchestration#Durable execution: the rules | reliability#Do it once
---
At three in the morning, after 6,000 documents, the server restarts. If your program now begins again, you lose hours, and you pay for 6,000 readings a second time. And if it happens again tomorrow, it never finishes.

So write down each finished step. This note is called a [[checkpoint]]. After a restart, the program looks at its notes and skips what is there.

## Steps in a chain

For each document there are several steps, and each gets the result of the one before. In Python, functions are values, and so they can be in a list:

```python
steps = [("read", lambda text: text.split()), ("count", lambda words: len(words))]
value = "three small words"
for name, fn in steps:
    value = fn(value)
    print(name, "->", value)
```

```output
read -> ['three', 'small', 'words']
count -> 3
```

For skipping, the note "done" is not enough. The next step needs the **result**, so store that.

## First the work, then the note

The order decides whether a crash loses something:

```python
for order in ["note first", "work first"]:
    notes, work = [], []
    try:
        if order == "note first":
            notes.append("read")
            raise RuntimeError("crash")
        work.append("read")
        raise RuntimeError("crash")
    except RuntimeError:
        print(order, "| noted:", notes, "| really done:", work)
```

```output
note first | noted: ['read'] | really done: []
work first | noted: [] | really done: ['read']
```

- **Note first**: the note says "done", and nothing was done. After the restart it is skipped, and the document is lost, without any error.
- **Work first**: it was done, and nobody knows. After the restart, it is done once more.

The second is better, since doing something twice is annoying, but losing it is worse. For most steps it does no harm at all.

```predict
Q: One step does not read, but **pays** an invoice. The crash comes after paying, and before the note. What happens after the restart?
- Nothing, because the payment was made >> The program does not know that. There is no note.
+ It pays a second time >> So steps that change something outside need their own protection: a key that the bank recognises ([[idempotency-key]]). Checkpoints alone are not enough.
- It reports an error >> From its point of view, everything is normal.
```

```build
=== task
`run_steps(doc_id, value, steps, done)` runs everything each time. `done` is a dictionary that survives crashes.

1. Use the pair `(doc_id, name)` as the key, because each **step** needs its own note.
2. If the step is not in `done`, run it, and store the result afterwards.
3. In both cases, go on with the stored result.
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

## What you have now

A night's work that never begins again from zero. In the test you can see both nights: step a ran once, b crashed and ran again, and c followed.

This way of working is called [[durable-execution]], and there are big programs that do nothing else. You have written its core in four lines.

It does not get lost any more. But will it be finished by the morning?
