---
title: Nobody waits for the slowest
stage: The parts that do the work
file: batching.py
gives: Several times more people on the same card
prod: [[continuous-batching]] made servers up to ten times faster. The downside is that one very long prompt can make everyone else's answers stutter. Servers get around it by reading long prompts in pieces, called "chunked prefill".
deep: inference#Batching | inference#Latency against throughput
---
A card computes one step for eight people almost as fast as for one. So serve in groups. But answers have different lengths. If the group waits for its slowest member, places stand empty. Better: whenever somebody finishes, the next one takes the place **at once**.

```build
=== task
`jobs` are `(name, arrives, steps)` in order of arrival. Return `(name, place, start, end)`, sorted by start and then place. With `continuous`, a free place is filled at the next step. Otherwise a new group starts only when **all** places are free, with those who have already arrived.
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
