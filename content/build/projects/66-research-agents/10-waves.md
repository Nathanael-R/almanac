---
title: Plan the work: what can happen at the same time?
stage: The parts that do the work
file: planning.py
gives: The shortest order of work
prod: A plan where some tasks wait for others is a [[dag|DAG]]. Airflow, GitHub Actions, `make` and spreadsheets all work out the order this way. It's called a *topological sort*.
deep: orchestration#Why use more than one | orchestration#The arithmetic of splitting
---
The question about the market has been divided into five tasks. Some of them have to wait for others: a comparison needs the numbers first, and the report needs everything. Others are completely independent. If you do them one after the other, you waste time.

The plan is a dictionary. For each task, it says what it has to wait for:

```python
from library import PLAN

for task, needs in PLAN.items():
    print(f"{task:8} waits for {needs}")
```

```output
size     waits for []
players  waits for []
rules    waits for []
compare  waits for ['size', 'players']
report   waits for ['compare', 'rules']
```

Such a plan is called a [[dag|DAG]], a directed graph without circles. You use such plans all the time: a spreadsheet calculates its cells in this order.

## In waves

Take all the tasks that do not have to wait for anything. That is the first **wave**, and they can all run at once. When they are finished, others become free. That is the second wave, and so on.

Whether a task is ready can be checked with sets. `<=` means "is contained in":

```python
finished = {"size", "rules"}
print({"size"} <= finished)
print({"size", "players"} <= finished)
print(set() <= finished)
```

```output
True
False
True
```

A task that waits for nothing is always ready.

## When nothing is ready any more

```predict
Q: The plan says: a waits for b, and b waits for a. What does your loop do?
- It begins with a >> It has to wait for b.
+ Nothing is ready, and it would run for ever >> If tasks are left and none is ready, there is a circle, or somebody is waiting for a task that does not exist. Then raise an error.
- It begins with both >> Neither has what it needs.
```

This is not a far-fetched case. In a real system, a language model writes the plan, and it does make such mistakes. The text of your error goes back to it, and it plans again. So write into it which tasks are affected.

```build
=== task
`waves(plan)` returns one task after the other at the moment. Return a list of waves:

1. As long as tasks are left, collect all those whose needs are finished, sorted by name.
2. If there are none, raise a `ValueError`.
3. Otherwise this is a wave. Mark its tasks as finished.
=== starter
def waves(plan: dict[str, list[str]]) -> list[list[str]]:
    return [[task] for task in plan]
=== lines
return [[task] for task in plan] :: One at a time, in the order they were written. That is slow, and right only by luck. Repeat instead: take all tasks whose needs are finished, call that a wave, mark them finished.
=== check
Groups what can run together :: waves(PLAN) == [["players", "rules", "size"], ["compare"], ["report"]]
Finds a circle :: _raises({"a": ["b"], "b": ["a"]})
Finds a missing task :: _raises({"a": ["ghost"]})
An empty plan is fine :: waves({}) == []
=== helpers
from library import PLAN
def _raises(p):
    try: waves(p)
    except ValueError: return True
    return False
=== hint
`ready = sorted(t for t, needs in plan.items() if t not in finished and set(needs) <= finished)`. If `ready` is empty while tasks are left, raise.
=== solution
def waves(plan: dict[str, list[str]]) -> list[list[str]]:
    finished, out = set(), []
    while len(finished) < len(plan):
        ready = sorted(t for t, needs in plan.items() if t not in finished and set(needs) <= finished)
        if not ready:
            raise ValueError(f"These wait for each other or for something missing: {sorted(set(plan) - finished)}")
        out.append(ready)
        finished |= set(ready)
    return out
```

## What you have now

Five tasks in three waves. In the first one, three workers read at the same time, and instead of five steps you wait for three.

This method is known as **topological sorting**. Now you know who may begin when. But do they know what they are supposed to do?
