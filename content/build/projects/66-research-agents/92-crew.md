---
title: The whole team at work
stage: The working program
file: crew.py
gives: Many workers at once, in the right order, and a report even when one fails
prod: Let one agent do all the writing. If several write different sections, the report starts to contradict itself. They can still share the reading.
deep: orchestration | architecture
---
`waves` says who can start when. Within a wave everybody works at the same time. Tasks that depend on others do not search at all. They work with what the others found.

If one worker fails, the report still comes, with a visible **gap**. A report that hides what is missing is worse than none.

```build
=== task
`run_team(goal, plan, worker, run_all, budget)`: go through `waves(plan)`. Tasks without needs are done by `worker(task, brief)`, all of a wave through `run_all(function, tasks)`, which works like `map`. Stop starting new work when the cost reaches `budget`. A worker that raises becomes a gap. Merge all claims with `merge_claims`. Return `{"lines", "sources", "gaps", "cost", "order"}`, with `order` the tasks that were started.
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
