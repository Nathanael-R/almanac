---
title: One program for people and for the clock
stage: The working program
file: cli.py
gives: A program you can start by hand or let the system start
prod: Let cron, Task Scheduler or EventBridge call `tick` every few minutes, and let your code decide what's due. Then a reboot or a missed call won't make a job run twice.
deep: harness#Runs nobody watches | deployment
---
Your program gets three commands:

| Command | Who uses it |
|---|---|
| `do TASK...` | a person who wants something done now |
| `skills` | a person who wants to know what it can do |
| `tick` | the system's timer, every few minutes |

`tick` looks at the clock, and starts whatever is due. Cron on Linux and the Task Scheduler on Windows can call it. If nothing is due, it simply ends.

Without anybody watching, three details become important.

## Write it down before you begin

The note "running" has to be in the file **before** the work starts. If it is only in memory, the next `tick` two minutes later is a new program. It reads the file, sees nothing, and starts the same job a second time.

## A failure must look like one

You know exit codes: 0 means that it worked. The agent has reached its step limit without finishing. If the program returns 0 anyway, the timer records a success each night, while the report has been missing for weeks:

```python
for state in ["done", "limit", "stopped"]:
    print(state, "->", 0 if state == "done" else 1)
```

```output
done -> 0
limit -> 1
stopped -> 1
```

## The agent chooses the file name

And so it can also choose `../../.bashrc`. You know this danger. This time real folders are involved, so ask the system where a path really leads:

```python
import os

root = os.path.abspath("work")
for path in ["report.txt", "../secret.txt"]:
    target = os.path.abspath(os.path.join(root, path))
    print(path, "| inside:", target.startswith(root + os.sep))
```

```output
report.txt | inside: True
../secret.txt | inside: False
```

Why `root + os.sep`, the folder with a slash at the end? Because `work-private` also begins with `work`.

```predict
Q: The nightly run says "done" every day, but the report has been empty since Friday. What does this teach you?
- The model has become worse >> Perhaps. But the more important question is why nobody noticed.
+ "Done" only means that the model has stopped. Check the result too >> Does the file exist, does it contain a total, is it from today? A small check after the run would have raised the alarm on Saturday.
- The agent should run twice a night >> Then there would be two empty reports.
```

```build
=== task
Three things are missing:

1. In `write_files`, refuse a path that does not lead into `root`.
2. In `work_on`, return 1 if the state is not `done`.
3. In `tick`, save the state **before** the work begins.
=== starter
import json, os
from datetime import datetime
import office
from clock import begin, decide, finish
from harness import Harness
from hooks import inside_only
from skills import catalogue, parse_skill

JOBS = [{"name": "report", "at": "07:00", "task": "Write the weekly report"}]
USAGE = """python run.py do TASK...   work on a task now
python run.py skills       what it knows how to do
python run.py tick         run whatever is due (let your system's scheduler call this)"""

def load_state() -> dict:
    if not os.path.exists("state.json"):
        return {}
    with open("state.json", encoding="utf-8") as f:
        return json.load(f)

def save_state(state: dict) -> None:
    with open("state.json", "w", encoding="utf-8") as f:
        json.dump(state, f, indent=1)

def write_files(files: dict) -> None:
    root = os.path.abspath("work")
    for path, text in files.items():
        target = os.path.abspath(os.path.join(root, path))
        if False:
            print(f"Refused to write {path}: outside of work/")
            continue
        os.makedirs(os.path.dirname(target), exist_ok=True)
        with open(target, "w", encoding="utf-8") as f:
            f.write(text)

def known_skills() -> dict:
    return {s["name"]: s for s in map(parse_skill, office.SKILLS.values())}

def work_on(task: str, limit: int) -> int:
    agent = Harness(office.model, office.TOOLS, ["save_file", "send_mail"], known_skills(), [inside_only], limit=limit)
    result = agent.run(task)
    for m in result["messages"]:
        if "call" in m:
            print(f"  {m['call']['name']} {json.dumps(m['call']['args'])[:80]}")
    write_files(agent.files)
    print(result["text"] or f"Not finished: {result['state']}")
    return 0

def main(argv: list[str], now: datetime | None = None, limit: int = 20) -> int:
    now = now or datetime.now()
    match argv:
        case ["do", *words] if words:
            return work_on(" ".join(words), limit)
        case ["skills"]:
            print(catalogue(known_skills()))
            return 0
        case ["tick"]:
            state, worst = load_state(), 0
            for job in JOBS:
                what = decide(job, state, now)
                print(f"{job['name']}: {what}")
                if what == "run":
                    begin(job, state, now)
                    worst = max(worst, work_on(job["task"], limit))
                    finish(job, state)
                    save_state(state)
            return worst
    print(USAGE)
    return 2
=== lines
begin(job, state, now) :: "Running" exists only in memory. A second tick two minutes later sees nothing and starts the same job again.
return 0 :: The run hit its limit, and the scheduler records a success. Nobody looks for weeks.
if False: :: The agent chooses the path. `../../.bashrc` is a path too.
=== check
Does the job :: _go(["do", "Write", "the", "weekly", "report"])[0] == 0
Leaves the report on disk :: "dollars" in _many([["do", "Write the weekly report"]], look=lambda: open("work/report.txt", encoding="utf-8").read())
Runs once per morning :: [o.split("\n")[0] for _, o in _many([["tick"], ["tick"]])] == ["report: run", "report: done"]
Marks the run before it starts :: _marked() is not None
A failure is a failure :: _go(["do", "Write the weekly report"], limit=2)[0] == 1
Stays in its folder :: _many([], look=lambda: (write_files({"../out.txt": "x"}), os.path.exists("../out.txt"))[1]) is False
Lists skills and usage :: "weekly-report" in _go(["skills"])[1] and _go([])[0] == 2
=== helpers
import contextlib, io, tempfile
T = datetime(2026, 12, 23, 7, 5)
def _many(calls, limit=20, look=None):
    here, out = os.getcwd(), []
    with tempfile.TemporaryDirectory() as d:
        os.makedirs(os.path.join(d, "in")); os.chdir(os.path.join(d, "in"))
        try:
            b = io.StringIO()
            for a in calls:
                b = io.StringIO()
                with contextlib.redirect_stdout(b): c = main(a, T, limit)
                out.append((c, b.getvalue()))
            if look:
                with contextlib.redirect_stdout(b): out = look()
        finally: os.chdir(here)
    return out
def _go(argv, limit=20): return _many([argv], limit)[0]
def _marked():
    real, seen = office.model, []
    def spy(s, m, t): seen.append(load_state().get("report", {}).get("running")); return real(s, m, t)
    office.model = spy
    try: _many([["tick"]])
    finally: office.model = real
    return seen[0]
=== hint
`os.path.abspath(os.path.join("work", path))` shows where a path really leads. Compare its beginning with the absolute path of the folder.
=== solution
import json, os
from datetime import datetime
import office
from clock import begin, decide, finish
from harness import Harness
from hooks import inside_only
from skills import catalogue, parse_skill

JOBS = [{"name": "report", "at": "07:00", "task": "Write the weekly report"}]
USAGE = """python run.py do TASK...   work on a task now
python run.py skills       what it knows how to do
python run.py tick         run whatever is due (let your system's scheduler call this)"""

def load_state() -> dict:
    if not os.path.exists("state.json"):
        return {}
    with open("state.json", encoding="utf-8") as f:
        return json.load(f)

def save_state(state: dict) -> None:
    with open("state.json", "w", encoding="utf-8") as f:
        json.dump(state, f, indent=1)

def write_files(files: dict) -> None:
    root = os.path.abspath("work")
    for path, text in files.items():
        target = os.path.abspath(os.path.join(root, path))
        if not target.startswith(root + os.sep):
            print(f"Refused to write {path}: outside of work/")
            continue
        os.makedirs(os.path.dirname(target), exist_ok=True)
        with open(target, "w", encoding="utf-8") as f:
            f.write(text)

def known_skills() -> dict:
    return {s["name"]: s for s in map(parse_skill, office.SKILLS.values())}

def work_on(task: str, limit: int) -> int:
    agent = Harness(office.model, office.TOOLS, ["save_file", "send_mail"], known_skills(), [inside_only], limit=limit)
    result = agent.run(task)
    for m in result["messages"]:
        if "call" in m:
            print(f"  {m['call']['name']} {json.dumps(m['call']['args'])[:80]}")
    write_files(agent.files)
    print(result["text"] or f"Not finished: {result['state']}")
    return 0 if result["state"] == "done" else 1

def main(argv: list[str], now: datetime | None = None, limit: int = 20) -> int:
    now = now or datetime.now()
    match argv:
        case ["do", *words] if words:
            return work_on(" ".join(words), limit)
        case ["skills"]:
            print(catalogue(known_skills()))
            return 0
        case ["tick"]:
            state, worst = load_state(), 0
            for job in JOBS:
                what = decide(job, state, now)
                print(f"{job['name']}: {what}")
                if what == "run":
                    begin(job, state, now)
                    save_state(state)
                    worst = max(worst, work_on(job["task"], limit))
                    finish(job, state)
                    save_state(state)
            return worst
    print(USAGE)
    return 2
```

## What you have built

An agent that knows its instructions, finds its tools, follows rules, listens to you, and starts work by itself in the morning. This is the pattern of professional agents. The model in the middle can be exchanged, and everything else is yours.

This agent finds its data with a tool. In most companies, however, the knowledge is spread over thousands of documents. The next project is the largest in the course, and one of the most common in practice: **ContextTrace**, which answers questions from company documents.

```work Mara, operations
"The nightly agent says 'done' every day, but the report has been empty since Friday."
- "Then the model got worse." >> Maybe. But why did nobody notice for four days?
+ "'Done' only means that the model stopped talking. Let's check the result: does the file exist, is there a total, is it from today?" >> Check the outcome and not the claim. A small test after the run would have called somebody on Saturday.
- "Run it twice a night." >> Two empty reports.
```
