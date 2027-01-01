---
title: Bisect: which change did it?
stage: The parts that do the work
file: bisect_change.py
gives: The guilty change among thirty, in five tests
prod: You may have used `git bisect` to find a bad commit. With AI it's just as often a prompt edit, a new model, a rebuilt index or a setting. Log all of those in one place and you can search them the same way.
deep: incidents#Bisecting an AI regression | incidents#First ten minutes
---
The quality has fallen from 92% to 74%. Since the last good check, 32 small things have been changed: prompts, settings, an index, a model. One of them is to blame.

To find out, you switch on a part of the changes and measure the quality. One such measurement takes 20 minutes. One by one, that would be up to 32 of them, a whole night.

```predict
Q: How many measurements do you need for 32 changes, if you do it cleverly?
- 32 >> One by one, if you are unlucky.
- 16 >> The first already removes half. So does the next.
+ 5 or 6 >> 32, 16, 8, 4, 2, 1. Each measurement halves what is left. This is called [[binary-search|binary search]].
```

## Always test the middle

You know two things: with none of the changes it was good, and with all of them it is bad. So somewhere in between, it tips over. Switch on the first half. If it is bad already, the culprit is among them. If not, it is in the other half:

```python
guilty = 11
good, bad = 0, 16
while bad - good > 1:
    middle = (good + bad) // 2
    if middle < guilty:
        good = middle
    else:
        bad = middle
    print(f"tested the first {middle:2} -> between {good} and {bad}")
print("it was number", bad)
```

```output
tested the first  8 -> between 8 and 16
tested the first 12 -> between 8 and 12
tested the first 10 -> between 10 and 12
tested the first 11 -> between 10 and 11
it was number 11
```

Four tests for 16 changes. For 1,000 it would be ten.

## First ask whether it is on the list at all

Perhaps none of your changes was to blame. The provider may have replaced the model, or people are asking something new. Then your search would point to some innocent change. So first test **all** of them together. If it is good, the cause is somewhere else, and you know this after a single measurement.

```python
from history import CHANGES, quality

print("none:", quality([]), "| all:", quality(CHANGES))
for n in range(1, 6):
    print(n, CHANGES[n - 1], quality(CHANGES[:n]))
```

```output
none: 0.9 | all: 0.71
1 ('prompt', 'v12') 0.9
2 ('index', '2026-03-08') 0.9
3 ('model', 'small-2') 0.9
4 ('reranker', 'off') 0.71
5 ('threshold', '0.4') 0.71
```

Here you can see where it tips over.

```build
=== task
`find_culprit(changes, good)` tests one after the other. `good(some)` says whether the system is good with these changes. Rewrite it:

1. First test all of them. If it is good, return `(None, 1)`.
2. Then keep a boundary where it is certainly good, and one where it is certainly bad. Always test the middle, until they are next to each other.
3. Return the guilty change and the number of tests, including the first one.
=== starter
def find_culprit(changes: list, good) -> tuple:
    runs = 0
    for i in range(len(changes)):
        runs += 1
        if not good(changes[:i + 1]):
            return changes[i], runs
    return None, runs
=== lines
for i in range(len(changes)) :: Right, but slow. If one test is an evaluation of 20 minutes, 30 tests take a night. Keep `lo` (known good) and `hi` (known bad), and always test the middle.
return None, runs :: First check **all** changes. If the system is good with every one of them, the cause is outside your list: a provider's update, or [[drift]]. That is a finding too.
=== check
Finds it :: find_culprit(CHANGES, lambda a: quality(a) > .85)[0] == ("reranker", "off")
Few runs :: find_culprit(list(range(32)), lambda a: 20 not in a) == (20, 6) :: One to confirm that it is bad, five to find it.
The first and the last :: find_culprit([1, 2, 3], lambda a: 1 not in a)[0] == 1 and find_culprit([1, 2, 3], lambda a: 3 not in a)[0] == 3
Not on the list :: find_culprit([1, 2, 3], lambda a: True) == (None, 1)
=== helpers
from history import CHANGES, quality
=== hint
`lo, hi = 0, len(changes)`. `while hi - lo > 1: mid = (lo + hi) // 2`. If `good(changes[:mid])`, then `lo = mid`, else `hi = mid`. The answer is `changes[hi - 1]`.
=== solution
def find_culprit(changes: list, good) -> tuple:
    if good(changes):
        return None, 1
    lo, hi, runs = 0, len(changes), 1
    while hi - lo > 1:
        mid = (lo + hi) // 2
        runs += 1
        if good(changes[:mid]):
            lo = mid
        else:
            hi = mid
    return changes[hi - 1], runs
```

## What you have now

The culprit among 32 changes, in six tests. You can do this with code using `git bisect`. With AI, it is just as often a prompt, an index or a setting. So write **every** change into one list, with the time. Without it there is nothing to search.

It would be even better if the bad change had never reached anybody.

```work Priya, on call
"Answers got worse on Tuesday. No errors, latency is normal, nobody deployed."
- "Then it's the model. Models get worse." >> Possible, and the easiest guess when there is no evidence.
+ "Nobody deployed *code*. What about the prompt, the index, the settings? And did the questions change?" >> Four lists to check in five minutes. Most "mysterious" problems are in one of them.
- "If there are no errors, it's fine." >> The system returned 200 OK and a wrong answer. That is exactly what makes AI systems hard to run.
```
