---
title: Workers: several at once, but not all
stage: The parts that do the work
file: workers.py
gives: A night shift that ends before morning
prod: In Python you'd use `asyncio.Semaphore(8)` or a pool. To choose the number, look at the **slowest thing they all share**. That's usually the provider's [[rate-limit]], and rarely your own processor.
deep: reliability#Overload | python-and-services
---
Reading a page takes four seconds. For 10,000 pages, one after the other, that is eleven hours. The night has eight.

But your computer is hardly working. For nearly all of the four seconds, it is **waiting** for the model. While it waits for one page, it could already have sent the next one. So do several at the same time, which is called [[concurrency]].

## Why not all at once?

Because the provider allows only a certain number of requests per minute, its [[rate-limit]]. If you send 10,000 at once, most of them are refused. So there is a fixed number of **workers**. Each takes a job, finishes it, and takes the next.

## Who takes the next job?

Always the one who is free first. For the plan, you only need to know when each of them is free:

```python
free = [0, 0]
for seconds in [4, 4, 2]:
    w = min(range(2), key=lambda i: free[i])
    print(f"worker {w}: from {free[w]} to {free[w] + seconds}")
    free[w] += seconds
```

```output
worker 0: from 0 to 4
worker 1: from 0 to 4
worker 0: from 4 to 6
```

`min(range(2), key=...)` does not look for the smallest number, but for the worker whose `free` is the smallest. If two are equal, the first one wins.

## How many do you need?

Not as many as possible. Each worker uses up part of the limit, which your other products need too. So look for the **smallest** number that is finished in time. Try 1, 2, 3, and so on:

```python
from workers import schedule_jobs

for n in [1, 2, 3]:
    plan = schedule_jobs([4] * 10, n)
    print(n, "workers: finished after", max(end for _, _, end in plan), "seconds")
```

```output
1 workers: finished after 40 seconds
2 workers: finished after 20 seconds
3 workers: finished after 16 seconds
```

With a deadline of 20 seconds, two are enough.

```predict
Q: A single document takes 30 seconds, and the deadline is 20. How many workers do you need?
- Two >> Both could not work on the same document.
+ No number is enough >> Workers share many jobs between them. They do not make a single one shorter. So the function returns `None`.
- 64, the maximum >> 63 of them would be watching.
```

```build
=== task
1. `schedule_jobs(seconds, workers)` returns `(worker, start, end)` for each job, in order. The next job goes to the worker who is free first.
2. `workers_needed(seconds, deadline, most)` returns the smallest number that finishes within the deadline, or `None` if even `most` are not enough.
=== starter
def schedule_jobs(seconds: list[float], workers: int) -> list[tuple[int, float, float]]:
    plan, t = [], 0
    for s in seconds:
        plan.append((0, t, t + s))
        t += s
    return plan

def workers_needed(seconds: list[float], deadline: float, most: int = 64) -> int | None:
    return most
=== lines
plan.append((0, t, t + s)) :: One worker does everything. Keep `free = [0] * workers`, the moment each is free, and pick the smallest.
return most :: As many as possible sounds safe. But each one uses up part of the rate limit that your daytime product needs too.
=== check
One after another :: schedule_jobs([4, 4], 1) == [(0, 0, 4), (0, 4, 8)]
Side by side :: schedule_jobs([4, 4, 2], 2) == [(0, 0, 4), (1, 0, 4), (0, 4, 6)]
The first free one takes it :: schedule_jobs([9, 1, 1], 2)[2] == (1, 1, 2)
Just enough workers :: workers_needed([4] * 10, 20) == 2 and workers_needed([30], 20) is None
=== hint
`w = min(range(workers), key=lambda i: free[i])`. For the number: try 1, 2, 3 … until `max(end)` is within the deadline.
=== solution
def schedule_jobs(seconds: list[float], workers: int) -> list[tuple[int, float, float]]:
    free, plan = [0] * workers, []
    for s in seconds:
        w = min(range(workers), key=lambda i: free[i])
        plan.append((w, free[w], free[w] + s))
        free[w] += s
    return plan

def workers_needed(seconds: list[float], deadline: float, most: int = 64) -> int | None:
    for n in range(1, most + 1):
        if max((end for _, _, end in schedule_jobs(seconds, n)), default=0) <= deadline:
            return n
    return None
```

## What you have now

A plan for the night, with as many workers as necessary and no more. In the experiment you can see how at first each additional worker helps, and then none of them do. Something else is holding you back then. Finding out what it is, is called looking for the **bottleneck**.

The documents are read in time. Can you trust what was read?

```play When is it finished?
look :: First more workers help. Then something else holds you back. What?
pick workers = 20:20, 5:5, 50:50, 100:100 :: Workers at the same time
pick limit = 600:600 a minute, 2000:2 000 a minute :: The provider allows
===
documents = 10000
import view
per_minute = min(workers * 60 / 5, limit); hours = documents / per_minute / 60
view.figures([("Hours", f"{hours:.1f}", "good" if hours <= 8 else "bad"), ("Documents per minute", f"{per_minute:.0f}")])
view.say("The provider's limit holds you back. More workers only bring more errors." if workers * 12 > limit else "Your number of workers holds you back.")
```
