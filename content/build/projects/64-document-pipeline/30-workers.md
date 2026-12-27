---
title: Several at once, but not all
stage: The parts that do the work
file: workers.py
gives: A night shift that ends before morning
prod: In Python you'd use `asyncio.Semaphore(8)` or a pool. To choose the number, look at the **slowest thing they all share**. That's usually the provider's [[rate-limit]], and rarely your own processor.
deep: reliability#Overload | python-and-services
---
Reading takes 4 seconds a page, and nearly all of it is **waiting** for the model. So do several at a time. All 10,000 at once gets you errors for too many requests. A fixed number of workers, each taking the next job when free, is called **bounded [[concurrency]]**.

```build
=== task
Given how long each job takes, return `(worker, start, end)` for every job, in order. The next job goes to the worker who is free first (the lowest number if equal). `workers_needed` returns the smallest number that finishes within `deadline`, at most `most`, or `None`.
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
