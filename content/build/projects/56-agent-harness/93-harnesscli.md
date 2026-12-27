---
title: From your command line, and from the clock
stage: The working program
file: cli.py
gives: A program you can start by hand or let the system start
prod: In production, wire `tick` to your OS or cloud scheduler (cron, Task Scheduler, or EventBridge) every few minutes and let your own code decide what is due. That way a reboot or a skipped ping never causes duplicate runs or lost state.
deep: harness#Runs nobody watches | deployment
---
All the pieces of your harness are ready; now they need a clean front door that both a teammate and a server scheduler can call. This CLI exposes three small commands: `do` to run a task on demand, `skills` to inspect what the agent knows how to do, and `tick` to check the clock and run any scheduled job that is due.

Running unattended brings three sharp edge cases you have to guard here. Persist `"running"` to `state.json` *before* the agent starts so an overlapping tick cannot double-fire, return a non-zero exit code when the agent hits its step limit so monitoring notices, and block any file path like `../../.bashrc` that tries to escape the `work/` folder.

```build
=== task
`main(argv, now, limit)` knows `do TASK...`, `skills` and `tick`. `do` prints one line per tool call and then the answer, and writes the agent's files into `work/`. A path that leads out of `work/` is refused with a printed line. `tick` looks at every job in `JOBS`, prints `name: run`, `name: busy` or `name: done`, and saves `state.json` **before the run starts** and again after it. Return 0 when the agent finished, 1 when it did not, 2 for usage.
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

```work Mara, operations
"The nightly agent says 'done' every day, but the report has been empty since Friday."
- "Then the model got worse." >> Maybe. But why did nobody notice for four days?
+ "'Done' only means that the model stopped talking. Let's check the result: does the file exist, is there a total, is it from today?" >> Check the outcome and not the claim. A small test after the run would have called somebody on Saturday.
- "Run it twice a night." >> Two empty reports.
```
