---
title: The average lies
stage: The parts that do the work
file: tail.py
gives: Numbers that show how it feels for the unlucky ones
prod: `p50`, `p95` and `p99` are on every dashboard. Two traps: you cannot average percentiles of several servers, and a user who makes twenty requests meets your p95 almost every session.
deep: observability#Three dashboards | reliability
---
Nine answers in one second, one in thirty. The average says 3.9 seconds, which **nobody** experienced. A [[p95|percentile]] says something real: "p95 = 8 s" means that 1 in 20 waits longer than 8 seconds.

```build
=== task
`percentile` returns the smallest value that at least `p` percent of the values do not exceed (nearest rank). `meets_tail(p, requests)` returns the chance that a user with so many requests sees at least one slower than that percentile.
=== starter
import math

def percentile(values: list[float], p: float) -> float:
    return sum(values) / len(values)

def meets_tail(p: float, requests: int) -> float:
    return 1 - p / 100
=== lines
sum(values) / len(values) :: The average. Sort, and take number `ceil(p / 100 × count)`, counted from one. Mind the zero-based list, and p = 0.
return 1 - p / 100 :: That is for one request. The chance that **all** are fast is `(p / 100) ** requests`. The rest is the chance of at least one slow.
=== check
The middle :: percentile([5, 1, 3], 50) == 3
Shows the unlucky :: percentile([1] * 9 + [30], 95) == 30 and percentile([1] * 9 + [30], 90) == 1
The ends work :: percentile([4, 2], 0) == 2 and percentile([4, 2], 100) == 4
Many requests :: round(meets_tail(95, 20), 2) == 0.64
=== hint
`sorted(values)[max(0, math.ceil(p / 100 * len(values)) - 1)]`
=== solution
import math

def percentile(values: list[float], p: float) -> float:
    return sorted(values)[max(0, math.ceil(p / 100 * len(values)) - 1)]

def meets_tail(p: float, requests: int) -> float:
    return 1 - (p / 100) ** requests
```
