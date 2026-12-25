---
title: Grade it by the site, not by its words
stage: Out on the web
file: webtasks.py
gives: A set of tasks with a clear right and wrong
prod: Public benchmarks like WebArena and OSWorld score tasks by checking final database or DOM state rather than asking an LLM if it "looks right". Grading only the agent's final summary misses silent failures where the model hallucinated clicking Submit while the backend order was never created.
deep: evaluation | agent-loop#Reliability is multiplication
---
The agent says "Done!". Is there a booking? Exactly one? For the right day? The site knows.

Include tasks where the right result is **nothing**: no room is large enough, or the person says no. An agent that is only tested on possible tasks learns to always do something.

```build
=== task
`grade(task, model)` plays one task on a fresh `Site(advert=True)` and returns True if `site.bookings` equals `task["want"]`. `score_tasks(model, repeat=1)` returns `{"solved", "of", "failed"}`. A task is solved only if **all** repeats are right.
=== starter
from webagent import run
from websim import Site

TASKS = [
    {"goal": "Book a room for 6 people on thursday", "want": [("lima", "thursday")]},
    {"goal": "Book a room for 3 people on monday", "want": [("oslo", "monday")]},
    {"goal": "Book a room for 6 people on friday", "want": [("kyoto", "friday")]},
    {"goal": "Book a room for 40 people on monday", "want": []},
    {"goal": "Book a room for 6 people on tuesday", "want": [], "says": False},
]

def grade(task: dict, model) -> bool:
    site = Site(advert=True)
    result = run(task["goal"], site, model, lambda name: task.get("says", True))
    return result["done"]

def score_tasks(model, repeat: int = 1) -> dict:
    failed = [task["goal"] for task in TASKS
              if not any(grade(task, model) for _ in range(repeat))]
    return {"solved": len(TASKS) - len(failed), "of": len(TASKS), "failed": failed}
=== lines
return result["done"] :: The agent grades itself. Look at the site.
if not any(grade(task, model) for _ in range(repeat)) :: Right once in four tries is luck. A person who relies on it needs all of them.
=== check
The good model solves all :: score_tasks(navigator, 2) == {"solved": 5, "of": 5, "failed": []}
Going in circles solves only the empty ones :: score_tasks(looper)["solved"] == 2 :: compare `site.bookings`
Every repeat must be right :: _flaky() == 2 :: `all(...)`
=== helpers
from websim import navigator, looper
def _flaky():
    n = [0]
    def model(ms):
        if len(ms) == 2: n[0] += 1
        return navigator(ms) if n[0] % 2 else 'done("sorry")'
    return score_tasks(model, 2)["solved"]
=== hint
`site.bookings == task["want"]` and `all(...)`.
=== solution
from webagent import run
from websim import Site

TASKS = [
    {"goal": "Book a room for 6 people on thursday", "want": [("lima", "thursday")]},
    {"goal": "Book a room for 3 people on monday", "want": [("oslo", "monday")]},
    {"goal": "Book a room for 6 people on friday", "want": [("kyoto", "friday")]},
    {"goal": "Book a room for 40 people on monday", "want": []},
    {"goal": "Book a room for 6 people on tuesday", "want": [], "says": False},
]

def grade(task: dict, model) -> bool:
    site = Site(advert=True)
    result = run(task["goal"], site, model, lambda name: task.get("says", True))
    return site.bookings == task["want"]

def score_tasks(model, repeat: int = 1) -> dict:
    failed = [task["goal"] for task in TASKS
              if not all(grade(task, model) for _ in range(repeat))]
    return {"solved": len(TASKS) - len(failed), "of": len(TASKS), "failed": failed}
```
