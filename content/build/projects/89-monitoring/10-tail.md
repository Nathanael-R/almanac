---
title: Percentiles: the average lies
stage: The parts that do the work
file: tail.py
gives: Numbers that show how it feels for the unlucky ones
prod: Dashboards show `p50`, `p95` and `p99`. Don't average them across servers, because the result means nothing. And remember that someone who sends twenty messages has almost a two in three chance of hitting one of your slowest 5%.
deep: observability#Three dashboards | reliability
---
Nine people get their answer after 1 second. The tenth waits for 30. How fast is your service?

```python
waits = [1] * 9 + [30]
print("average:", sum(waits) / len(waits))
print("sorted: ", sorted(waits))
```

```output
average: 3.9
sorted:  [1, 1, 1, 1, 1, 1, 1, 1, 1, 30]
```

3.9 seconds. Nobody waited that long. Nine were much faster, and one was much slower. The average describes a person who does not exist, and hides the one who is just about to give up.

## Ask for the boundary

A better question is: "How long do 95 out of 100 people wait **at most**?" This is the 95th [[p95|percentile]], or p95 for short. You sort the values and count off:

```python
import math

values = sorted([5, 1, 3, 9, 7, 2, 8, 4, 10, 6])
for p in [50, 90, 95]:
    place = math.ceil(p / 100 * len(values))
    print(f"p{p}: number {place} of {len(values)} -> {values[place - 1]}")
```

```output
p50: number 5 of 10 -> 5
p90: number 9 of 10 -> 9
p95: number 10 of 10 -> 10
```

`ceil` rounds up, because "at least 95%" must be reached. And since lists begin at 0, there is a `- 1`. At p = 0 the place would be -1, which in Python is the **last** element. So use `max(0, ...)`.

## 5% is not rare

Every twentieth answer is slow. That does not sound bad. But somebody who chats sends twenty messages:

```python
for messages in [1, 5, 20]:
    all_fast = 0.95 ** messages
    print(f"{messages:2} messages: {1 - all_fast:.0%} meet at least one slow answer")
```

```output
 1 messages: 5% meet at least one slow answer
 5 messages: 23% meet at least one slow answer
20 messages: 64% meet at least one slow answer
```

The chance that all are fast is multiplied for each message. After twenty, almost two out of three people have met a slow one. "Rare" depends on how often you look.

```predict
Q: You have two servers. The first has a p95 of 2 seconds, the second of 8. What is the p95 of both together?
- 5 seconds, the middle >> And if the second gets only every hundredth request?
+ You cannot say this from these two numbers >> For a percentile, you need all the values. Averages of percentiles mean nothing, although many dashboards show them.
- 8 seconds, the worse one >> At most that. But how much exactly, you do not know.
```

```build
=== task
1. `percentile(values, p)` returns the average. Sort, and return number `ceil(p / 100 * count)`, counted from 1. For p = 0, it is the first.
2. `meets_tail(p, requests)`: the chance of meeting **at least one** slow answer in so many requests.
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

## What you have now

A number that does not forget the unlucky ones. From now on, if somebody mentions an average waiting time, ask for the p95.

It measures how fast the answers come. But the worst failures of AI systems are not slow at all.
