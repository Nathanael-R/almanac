---
title: The whole team at work
stage: The working program
file: crew.py
gives: Many workers at once, in the right order, and a report even when one fails
prod: Let one agent do all the writing. If several write different sections, the report starts to contradict itself. They can still share the reading.
deep: orchestration | architecture
---
All your parts come together in `run_team`:

| Step | Function | From lesson |
|---|---|---|
| who begins when? | `waves` | 1 |
| explain the task | `brief` | 2 |
| read | `worker` (your `investigate`) | 6 |
| put it together | `merge_claims` | 3 |

Within a wave, everybody works at the same time. Tasks that wait for others ("compare", "report") do not search at all. They work with what is there.

## Who runs them at the same time?

`run_team` leaves this to somebody else. It gets a function `run_all` that works like Python's `map`: it calls a function for each element. In a test, `map` itself is enough, one after the other. In the real program, it can be one that uses several threads:

```python
from concurrent.futures import ThreadPoolExecutor

def work(task):
    return f"{task} done"

print(list(map(work, ["size", "rules"])))
with ThreadPoolExecutor() as pool:
    print(list(pool.map(work, ["size", "rules"])))
```

```output
['size done', 'rules done']
['size done', 'rules done']
```

The same result, in the same order. The rest of the program does not notice.

## If one of them fails

Three workers read, and one breaks down. Do you throw away the work of the other two? Better to wrap the worker in a function that turns an error into an empty result, with a gap:

```python
def safely(task):
    try:
        if task == "rules":
            raise TimeoutError("Timeout")
        return {"claims": [task], "gaps": []}
    except Exception as e:
        return {"claims": [], "gaps": [f"{task}: {e}"]}

print([safely(t) for t in ["size", "rules"]])
```

```output
[{'claims': ['size'], 'gaps': []}, {'claims': [], 'gaps': ['rules: Timeout']}]
```

The report appears anyway, and says what is missing.

```predict
Q: The brief says: "Use at most 5 searches." Is the budget safe now?
- Yes, the worker knows about it >> A model may ignore a sentence, or miscount.
+ No, the code has to add it up and stop >> The brief helps a worker to plan. The limit is kept by the program that counts.
- Yes, if it is written in capitals >> Shouting does not help a model to count.
```

```build
=== task
Two safeguards do not work yet:

1. In `safely`, **every** error of a worker must become a gap.
2. Before each wave, check whether `cost` has reached the `budget`. If it has, start nothing more.
=== starter
from briefing import brief
from planning import waves
from sources import merge_claims

def run_team(goal: str, plan: dict[str, list[str]], worker, run_all, budget: float = 20) -> dict:
    claims, opened, gaps, order, cost = [], {}, [], [], 0

    def safely(task: str) -> dict:
        others = [t for t in searching if t != task]
        try:
            return worker(task, brief(goal, task, others, {}))
        except ZeroDivisionError as e:
            return {"claims": [], "opened": {}, "cost": 0, "gaps": [f"{task}: {e}"]}

    for wave in waves(plan):
        searching = [t for t in wave if not plan[t]]
        if not searching:
            continue
        if False:
            gaps += [f"{t}: the budget was used up" for t in searching]
            continue
        order += searching
        for result in run_all(safely, searching):
            claims += result["claims"]
            opened.update(result["opened"])
            gaps += result["gaps"]
            cost += result["cost"]
    merged = merge_claims(claims, opened)
    return {"lines": merged["lines"], "sources": merged["sources"], "gaps": gaps, "cost": cost, "order": order}
=== lines
except ZeroDivisionError as e: :: One failed worker takes the results of all the others with it.
if False: :: The budget is only written in the brief. A model may ignore a sentence. Your code does not.
=== check
All parts in one report :: len(_team()["lines"]) >= 4 and len(_team()["sources"]) >= 4
Follows the plan :: set(_team()["order"]) == {"size", "players", "rules"}
A failure is a gap, not the end :: _fail()["gaps"] == ["rules: Timeout"] and len(_fail()["lines"]) >= 3
Stops at the budget :: _team(budget=0)["order"] == [] and len(_team(budget=0)["gaps"]) == 3
Workers know about each other :: "size" in _briefs()["players"]
Runs a wave together :: _sizes() == [3]
=== helpers
from fieldwork import investigate
from library import PLAN
from web import open_page, search
def _w(t, b): return investigate(t, search, open_page, 3, {"blog.example"})
def _team(**k): return run_team("The market", PLAN, _w, map, **k)
def _fail():
    def w(t, b):
        if t == "rules": raise RuntimeError("Timeout")
        return _w(t, b)
    return run_team("g", PLAN, w, map)
def _briefs(): seen = {}; run_team("g", PLAN, lambda t, b: (seen.update({t: b}), _w(t, b))[1], map); return seen
def _sizes():
    n = []
    def together(f, ts): ts = list(ts); n.append(len(ts)); return map(f, ts)
    run_team("g", PLAN, _w, together); return n
=== hint
Wrap the worker in a small function that catches errors and returns an empty result with a gap. Then `run_all` never sees an exception.
=== solution
from briefing import brief
from planning import waves
from sources import merge_claims

def run_team(goal: str, plan: dict[str, list[str]], worker, run_all, budget: float = 20) -> dict:
    claims, opened, gaps, order, cost = [], {}, [], [], 0

    def safely(task: str) -> dict:
        others = [t for t in searching if t != task]
        try:
            return worker(task, brief(goal, task, others, {}))
        except Exception as e:
            return {"claims": [], "opened": {}, "cost": 0, "gaps": [f"{task}: {e}"]}

    for wave in waves(plan):
        searching = [t for t in wave if not plan[t]]
        if not searching:
            continue
        if cost >= budget:
            gaps += [f"{t}: the budget was used up" for t in searching]
            continue
        order += searching
        for result in run_all(safely, searching):
            claims += result["claims"]
            opened.update(result["opened"])
            gaps += result["gaps"]
            cost += result["cost"]
    merged = merge_claims(claims, opened)
    return {"lines": merged["lines"], "sources": merged["sources"], "gaps": gaps, "cost": cost, "order": order}
```

## What you have now

A team that reads at the same time, keeps to the plan, stays within its budget, and copes with failures. Notice that the writing is done in one place. If several agents each write a section, the report contradicts itself. You can share the reading, but not the writing.

The result is still a dictionary. Nobody wants to hand that to their boss.
