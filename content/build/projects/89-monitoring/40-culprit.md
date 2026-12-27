---
title: Which change did it?
stage: The parts that do the work
file: bisect_change.py
gives: The guilty change among thirty, in five tests
prod: Engineers already rely on `git bisect` to hunt down bad code commits, but in AI systems the culprit is just as often a prompt edit, model swap, index rebuild, or config flag. Logging every one of those changes on a single timeline lets you bisect any quality drop in minutes.
deep: incidents#Bisecting an AI regression | incidents#First ten minutes
---
Quality dropped from 92% to 74% sometime over the past week, and thirty-two small tweaks went out since the last green check: prompt edits, chunk-size adjustments, a reranker flag, and a few code deploys. Testing each change one by one when a full evaluation takes twenty minutes would burn through an entire night.

Instead of walking the list linearly, you can cut the search space in half on every single run. First confirm the system really fails with *all* changes turned on (if it still passes, the culprit is outside your change log, like traffic drift or a provider update). Then repeatedly test the midpoint between your known-good and known-bad boundaries to pinpoint the exact breaking change in just a handful of runs.

```predict
Q: 32 changes since quality was last good. How many test runs until you know which one?
- 32 >> One by one, if you are unlucky.
- 16 >> The first test already removes half. So does the next.
+ 5 >> 32, 16, 8, 4, 2, 1. Halving is called [[binary-search|binary search]], and it is why keeping a list of changes pays off.
```

```build
=== task
`good(active)` tests the system with the given changes switched on. With none it is good, with all it is bad. Find the first change that makes it bad and return `(change, test runs)`. If it is still good with all of them, return `(None, 1)`.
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

```work Priya, on call
"Answers got worse on Tuesday. No errors, latency is normal, nobody deployed."
- "Then it's the model. Models get worse." >> Possible, and the easiest guess when there is no evidence.
+ "Nobody deployed *code*. What about the prompt, the index, the settings? And did the questions change?" >> Four lists to check in five minutes. Most "mysterious" problems are in one of them.
- "If there are no errors, it's fine." >> The system returned 200 OK and a wrong answer. That is exactly what makes AI systems hard to run.
```
