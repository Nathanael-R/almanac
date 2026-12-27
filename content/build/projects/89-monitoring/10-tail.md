---
title: The average lies
stage: The parts that do the work
file: tail.py
gives: Numbers that show how it feels for the unlucky ones
prod: Every operations dashboard tracks `p50`, `p95`, and `p99`, yet two subtle traps catch teams off guard: you can never average percentiles across servers (you must aggregate raw histograms), and a power user making twenty turns in one session hits your p95 slow path almost two-thirds of the time.
deep: observability#Three dashboards | reliability
---
Imagine nine requests finish in 1 second and the tenth stalls for 30 seconds. The average reports 3.9 seconds, a tidy number that **nobody** actually waited. Averages hide spikes behind happy traffic, which is why engineers measure tail latency with a [[p95|percentile]] instead: sorting the real durations and reading the boundary that 95% of requests stay under.

Tail latency matters even more in multi-turn AI apps than on static web pages. A 1-in-20 slow reply sounds rare on a single request, yet someone who sends 20 chat messages in a session faces a `1 - 0.95^20` (64%) chance of hitting at least one painfully slow response before they close the tab.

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
