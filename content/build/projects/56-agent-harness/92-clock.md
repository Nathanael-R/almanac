---
title: Start it at seven, once
stage: The working program
file: clock.py
gives: An agent that runs without you, and never twice
prod: Scheduled agents usually break in one of two ways: a slow run overlaps with the next scheduled tick, or a crash leaves a job stuck "running" forever while a restart fires off a pile of missed runs at once. In multi-server production setups, store this clock state in a shared database and claim each slot atomically like a [[lease]].
deep: harness#Runs nobody watches | orchestration
---
Some of the most valuable agents never sit inside a chat window at all: they wake up at 07:00 to draft a weekly report, or check an inbox every thirty minutes while nobody is watching. Because no human is clicking "Run" and eyeballing the screen, the scheduler has to be careful on its own.

Every time the clock checks in, it needs clear answers to three questions: which planned slot are we in right now (at 06:00, a daily 07:00 job still belongs to yesterday's slot), has that slot already finished, and is a previous run still underway, or crashed hours ago and needs its lock expired? Getting those three checks right stops duplicate reports and forever-stuck jobs.

```build
=== task
A job has `name` and either `at` (`"07:00"`, daily) or `every` (minutes, counted from midnight). `slot(job, now)` returns the latest planned time not after `now`. `decide(job, state, now)` returns `"busy"` if a run started less than `patience` minutes ago and has not finished, `"done"` if this slot was already run, else `"run"`. `begin` and `finish` write to `state[name]`: `running` and `last` as ISO text, so that it can be saved as JSON.
=== starter
from datetime import datetime, timedelta

def slot(job: dict, now: datetime) -> datetime:
    midnight = now.replace(hour=0, minute=0, second=0, microsecond=0)
    if "every" in job:
        minutes = now.hour * 60 + now.minute
        return midnight + timedelta(minutes=minutes - minutes % job["every"])
    hour, minute = map(int, job["at"].split(":"))
    planned = midnight + timedelta(hours=hour, minutes=minute)
    if False:
        planned -= timedelta(days=1)
    return planned

def decide(job: dict, state: dict, now: datetime, patience: int = 60) -> str:
    entry = state.get(job["name"], {})
    if entry.get("running") and True:
        return "busy"
    if entry.get("last") == slot(job, now).isoformat() and not entry.get("running"):
        return "done"
    return "run"

def begin(job: dict, state: dict, now: datetime) -> None:
    state[job["name"]] = {"running": now.isoformat(), "last": now.isoformat()[:10]}

def finish(job: dict, state: dict) -> None:
    state[job["name"]]["running"] = None
=== lines
if False: :: At 06:00 the slot is 07:00 today, which has not happened. The report runs an hour early.
True :: The program crashed at night while "running". From then on it is busy for ever.
"last": now.isoformat()[:10] :: Remembers only the day. A job that runs every hour runs once a day.
=== check
Before seven, it is yesterday's :: slot(DAILY, _d("06:00")) == datetime(2026, 12, 22, 7) and slot(DAILY, _d("07:00")) == datetime(2026, 12, 23, 7)
Every 30 minutes :: slot({"name": "b", "every": 30}, _d("10:47")) == _d("10:30")
Runs once per slot :: _day() == ["run", "done", "done"]
Hourly jobs run each hour :: _hours() == ["run", "run", "done"]
Two never overlap :: _overlap(10) == "busy"
A crashed run does not block for ever :: _overlap(200) == "run"
Can be saved as JSON :: json.loads(json.dumps(_state())) == _state()
=== helpers
import json
DAILY = {"name": "report", "at": "07:00"}
def _d(t): return datetime(2026, 12, 23, int(t[:2]), int(t[3:]))
def _go(job, times):
    s, out = {}, []
    for t in times:
        out.append(decide(job, s, _d(t)))
        if out[-1] == "run": begin(job, s, _d(t)); finish(job, s)
    return out
def _day(): return _go(DAILY, ["07:03", "07:10", "23:00"])
def _hours(): return _go({"name": "h", "every": 60}, ["08:01", "09:00", "09:59"])
def _overlap(minutes): s = {}; begin({"name": "h", "every": 5}, s, _d("08:00")); return decide({"name": "h", "every": 5}, s, _d("08:00") + timedelta(minutes=minutes))
def _state(): s = {}; begin(DAILY, s, _d("07:03")); return s
=== hint
For `every`: the minutes since midnight, rounded down to a multiple. `minutes - minutes % job["every"]`.
=== solution
from datetime import datetime, timedelta

def slot(job: dict, now: datetime) -> datetime:
    midnight = now.replace(hour=0, minute=0, second=0, microsecond=0)
    if "every" in job:
        minutes = now.hour * 60 + now.minute
        return midnight + timedelta(minutes=minutes - minutes % job["every"])
    hour, minute = map(int, job["at"].split(":"))
    planned = midnight + timedelta(hours=hour, minutes=minute)
    if planned > now:
        planned -= timedelta(days=1)
    return planned

def decide(job: dict, state: dict, now: datetime, patience: int = 60) -> str:
    entry = state.get(job["name"], {})
    if entry.get("running") and now - datetime.fromisoformat(entry["running"]) < timedelta(minutes=patience):
        return "busy"
    if entry.get("last") == slot(job, now).isoformat() and not entry.get("running"):
        return "done"
    return "run"

def begin(job: dict, state: dict, now: datetime) -> None:
    state[job["name"]] = {"running": now.isoformat(), "last": slot(job, now).isoformat()}

def finish(job: dict, state: dict) -> None:
    state[job["name"]]["running"] = None
```

```play A day in the life of the clock
pick every = 15:Every 15 minutes, 60:Every hour :: Planned
pick takes = 5:5 minutes, 40:40 minutes, 90:90 minutes :: One run takes
===
import view
from datetime import datetime, timedelta
from clock import decide, begin, finish
job, state, t, end, runs, skipped = {"name": "j", "every": every}, {}, datetime(2026, 12, 23, 8), None, [], 0
while t.hour < 13:
    if end and t >= end: finish(job, state); end = None
    what = decide(job, state, t, 120)
    if what == "run": begin(job, state, t); runs.append(t); end = t + timedelta(minutes=takes)
    elif what == "busy" and t.minute % every == 0: skipped += 1
    t += timedelta(minutes=5)
view.lanes([("Runs", (r.hour - 8) * 60 + r.minute, (r.hour - 8) * 60 + r.minute + takes, r.strftime("%H:%M")) for r in runs], "Minutes after 08:00", 360)
view.say(f"{len(runs)} runs, {skipped} planned starts skipped because one was still going.")
```
