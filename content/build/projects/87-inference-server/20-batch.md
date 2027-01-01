---
title: Continuous batching: nobody waits for the slowest
stage: The parts that do the work
file: batching.py
gives: Several times more people on the same card
prod: [[continuous-batching]] made servers up to ten times faster. The downside is that one very long prompt can make everyone else's answers stutter. Servers get around it by reading long prompts in pieces, called "chunked prefill".
deep: inference#Batching | inference#Latency against throughput
---
A graphics card can calculate one step for eight people in almost the same time as for one. So serving one after the other would be a waste. You serve them in a group, a [[batch]].

But answers have different lengths. One person asks for the time, another for a poem. If you start as a group and wait until **all** have finished, the short one's place stays empty for a long time. It is like a taxi for four that only takes new passengers when the last one has got out.

It is better to be like a ski lift: as soon as a seat is free, the next one sits down. This is called [[continuous-batching]].

```python
from batching import run_batch

jobs = [("poem", 0, 9), ("time", 0, 2), ("mail", 0, 4), ("list", 0, 3)]
for continuous in [False, True]:
    print("continuous" if continuous else "groups")
    for name, place, start, end in run_batch(jobs, 2, continuous):
        print(f"  place {place}: {' ' * start}{'#' * (end - start)} {name}")
```

```output
groups
  place 0: ######### poem
  place 1: ## time
  place 0:          #### mail
  place 1:          ### list
continuous
  place 0: ######### poem
  place 1: ## time
  place 1:   #### mail
  place 1:       ### list
```

Each `#` is one step. Above, place 1 is empty for seven steps, although two people are waiting. Below, there is no gap.

## Step by step

The easiest way to write such a program is to let the time run and to ask at each step: which places are free, and who has arrived?

```python
free = [5, 2]
for t in [0, 2, 5]:
    print("time", t, "-> free places:", [p for p in range(2) if free[p] <= t])
```

```output
time 0 -> free places: []
time 2 -> free places: [1]
time 5 -> free places: [0, 1]
```

`free[p]` is the time at which place `p` becomes free. For the group version, the additional rule is: go on only if **all** places are free.

```predict
Q: Continuous batching is up to ten times faster. When does it bring nothing at all?
- If there are many people >> That is exactly when it helps.
+ If all answers have the same length >> Then nobody gets out early, and both ways are the same. Its advantage comes from the differences.
- If the answers are very long >> What matters is how different they are, and not how long.
```

```build
=== task
`run_batch` serves one after the other. `jobs` are `(name, arrives, steps)`, in the order of arrival. Go through the time `t` from 0:

1. Find the free places.
2. If `continuous`, or if all places are free, give each free place to the next one waiting, provided that `arrives <= t`.
3. Note `(name, place, start, end)`, and until when the place is taken.
=== starter
def run_batch(jobs: list[tuple[str, int, int]], places: int, continuous: bool = True) -> list[tuple[str, int, int, int]]:
    out, t = [], 0
    for name, arrives, steps in jobs:
        start = max(t, arrives)
        out.append((name, 0, start, start + steps))
        t = start + steps
    return out
=== lines
out.append((name, 0, start :: One person at a time, on a machine made for many. Go through time step by step instead: at each `t`, which places are free, and who is waiting?
=== check
Side by side :: run_batch([("a", 0, 2), ("b", 0, 5)], 2) == [("a", 0, 0, 2), ("b", 1, 0, 5)]
Takes the free place at once :: run_batch(_J, 2)[2] == ("c", 0, 2, 4)
Groups wait for the slowest :: run_batch(_J, 2, continuous=False)[2] == ("c", 0, 5, 7)
Nobody starts before arriving :: run_batch([("a", 3, 1)], 2) == [("a", 0, 3, 4)] and run_batch([("a", 3, 1)], 2, False) == [("a", 0, 3, 4)]
Continuous is never slower :: max(j[3] for j in run_batch(_J, 2)) <= max(j[3] for j in run_batch(_J, 2, False))
=== helpers
_J = [("a", 0, 2), ("b", 0, 5), ("c", 0, 2), ("d", 1, 2)]
=== hint
`free = [0] * places` holds the time each place becomes free. In a loop over `t`: `open = [p for p in range(places) if free[p] <= t]`. For groups, only go on if `len(open) == places`. Then give open places to those waiting with `arrives <= t`.
=== solution
def run_batch(jobs: list[tuple[str, int, int]], places: int, continuous: bool = True) -> list[tuple[str, int, int, int]]:
    waiting, free, out, t = list(jobs), [0] * places, [], 0
    while waiting:
        open_places = [p for p in range(places) if free[p] <= t]
        if continuous or len(open_places) == places:
            for p in open_places:
                if waiting and waiting[0][1] <= t:
                    name, _, steps = waiting.pop(0)
                    free[p] = t + steps
                    out.append((name, p, t, t + steps))
        t += 1
    return out
```

## What you have now

Several times as many people on the same card, just by better planning. This one idea made model servers up to ten times faster.

One disadvantage remains: if somebody comes in with a very long prompt, everybody else has to wait for a moment while it is read. So real servers read it in small portions.

The places are well used. Now for more places.
