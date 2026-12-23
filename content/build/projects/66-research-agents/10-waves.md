---
title: What can happen at the same time?
stage: The parts that do the work
file: planning.py
gives: The shortest order of work
prod: A plan where tasks wait for others is a [[dag|DAG]], a graph without circles. Airflow, GitHub Actions, `make` and spreadsheets all use this algorithm, the *topological sort*.
deep: orchestration#Why use more than one | orchestration#The arithmetic of splitting
---
"Compare" needs "size" and "players" first. "Rules" needs nothing. The main agent, the [[orchestrator]], writes such a plan, and you turn it into **waves**: everything in one wave can run at once.

```build
=== task
`plan` maps each task to the tasks it waits for. Return a list of waves, names sorted inside each wave. Raise `ValueError` for a circle, and for a task that waits for something not in the plan.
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

A model writes this plan, so circles and invented tasks will happen. The error text goes back to it, and it plans again.
