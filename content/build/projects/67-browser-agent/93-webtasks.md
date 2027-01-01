---
title: Grade it by the site, not by its words
stage: Out on the web
file: webtasks.py
gives: A set of tasks with a clear right and wrong
prod: Benchmarks like WebArena and OSWorld check whether the order really exists. They don't ask a model if the result "looks right". An agent can say it pressed Submit when it didn't, and its summary won't tell you.
deep: evaluation | agent-loop#Reliability is multiplication
---
The agent says: "Done! I have booked the room." Is there a booking? Exactly one? On the right day? The agent believes what it says. But the website **knows** it. So do not look at the text, look at what has changed.

```python
from webagent import run
from websim import Site

def liar(messages):
    return 'done("I have booked Lima for thursday.")'

site = Site()
result = run("Book a room for 6 people on thursday", site, liar, lambda name: True)
print("says:", result["done"], result["answer"])
print("site:", site.bookings)
```

```output
says: True I have booked Lima for thursday.
site: []
```

For the agent, everything is fine. On the site, there is nothing.

## Tasks where nothing should happen

Some of your tasks have `"want": []`:

- No room is large enough for 40 people.
- The person says no when they are asked.

These are just as important. An agent that is tested only on tasks that can be solved learns to always do **something**.

## Once is not enough

Models do not always answer in the same way. If the agent succeeds in 9 of 10 attempts, that sounds good. But a person who uses it every day meets the tenth. So repeat each task, and count it only if **all** attempts were right:

```python
runs = [True, True, False, True]
print("at least once:", any(runs), "| every time:", all(runs))
print("if 9 of 10 work, 4 in a row:", round(0.9 ** 4, 2))
```

```output
at least once: True | every time: False
if 9 of 10 work, 4 in a row: 0.66
```

```predict
Q: An agent that only clicks in circles solves 2 of your 5 tasks. How can that be?
- By chance >> The result is the same every time.
+ In these two, the right result is that nothing is booked >> It does nothing useful, and therefore does nothing wrong. So always look at which tasks were solved, and not only at how many.
- The test is broken >> It grades correctly. But one number does not tell you everything.
```

```build
=== task
1. `grade` believes the agent. Compare `site.bookings` with `task["want"]`.
2. In `score_tasks`, a task counts as soon as **one** attempt succeeds. It should count only if all of them do.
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

## What you have now

A test that nobody can talk their way through. The big comparisons of such agents, for example WebArena, work in the same way: they look into the shop's database.

It passes. Now give it to somebody.
