---
title: Scheduled runs: start it at seven, once
stage: The working program
file: clock.py
gives: An agent that runs without you, and never twice
prod: Scheduled agents tend to go wrong in two ways. A slow run is still going when the next one starts, or a crash leaves a job marked "running" for good. If you have several servers, keep this in a shared database and let one server claim each run, like a [[lease]].
deep: harness#Runs nobody watches | orchestration
---
The report should be ready at seven, every day. That sounds easy: look at the clock every few minutes, and start if it is seven. But what if the computer was switched off at seven? If a run takes longer than expected? If it crashes in the middle? Nobody is there to notice. So the clock has to answer three questions.

## 1. Which run is due?

Think in **slots**. A slot is a planned time. The question is not "is it seven o'clock?", but "which was the latest planned time?" At 06:00, that was seven o'clock **yesterday**:

```python
from datetime import datetime, timedelta

for now in [datetime(2026, 12, 23, 6, 0), datetime(2026, 12, 23, 9, 30)]:
    planned = now.replace(hour=7, minute=0)
    if planned > now:
        planned -= timedelta(days=1)
    print(now, "-> slot", planned)
```

```output
2026-12-23 06:00:00 -> slot 2026-12-22 07:00:00
2026-12-23 09:30:00 -> slot 2026-12-23 07:00:00
```

With this, a missed run is made up for. If the computer starts at 9:30, the slot is seven o'clock today, and it has not been done yet.

For "every 30 minutes", round down to the last multiple:

```python
minutes = 10 * 60 + 47
print(minutes, "->", minutes - minutes % 30, "=", f"{(minutes - minutes % 30) // 60}:{(minutes - minutes % 30) % 60}")
```

```output
647 -> 630 = 10:30
```

## 2. Has this slot been done?

So write down which **slot** was done last, and not only the day. A job that runs every hour would otherwise run only once a day.

## 3. Is somebody still working on it?

Before a run, "running since ..." is written down, and removed at the end. If a second one starts, it sees this and does nothing. But what if the first one crashed? Then the note stays for ever, and the job never runs again. So a note has a limited life. After an hour it no longer counts. This is known as a [[lease]].

```predict
Q: A run usually takes ten minutes. You set the time after which a note is no longer valid to five minutes. What happens?
- Nothing special >> Think about what the clock sees in the sixth minute.
+ After five minutes a second run starts while the first is still working >> The limit must be clearly longer than the slowest normal run.
- The first run is stopped >> Nobody stops it. Both of them work on.
```

```build
=== task
Three things are wrong:

1. In `slot`, take yesterday's time if today's is still in the future.
2. In `decide`, a job counts as busy only if it started less than `patience` minutes ago.
3. In `begin`, store the **slot** as `last`, with `slot(job, now).isoformat()`, and not only the day.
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

## What you have now

A clock that makes up for missed runs, never runs twice, and recovers after a crash. If you have several servers, this note belongs in a shared database.

One lesson is left: the program that a person and a clock can both start.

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
