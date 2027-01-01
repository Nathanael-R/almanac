---
title: The watchman: once, and for a good reason
stage: The working program
file: watchman.py
gives: Alarms people trust, because each one means something and comes only once
prod: If a team gets forty alarms a day, nobody looks at the forty-first, and that might be the real one. It's called alert fatigue. Only send an alarm if there's something a person can do about it.
deep: observability | incidents
---
All your measuring tools now get one user: a watchman who makes his round every few minutes. He checks four things:

| Problem | How he notices it | Level |
|---|---|---|
| `quality` | `alarm` over 1 hour and 6 hours | depends |
| `drift` | `psi` of the last day compared with the week before | ticket |
| `slow` | p95 of the last hour above 8 seconds | ticket |
| `silence` | no events at all in the last hour | wake someone |

## Silence is not a good sign

If the whole system is down, there are no bad answers. All the numbers look perfect, because there are none. So the watchman must ask: is anybody there at all?

```python
from watchman import check

busy = [{"at": 190 + i / 20, "topic": "billing", "ms": 900, "good": True} for i in range(200)]
print("at hour 200:", check(busy, 200))
print("at hour 203:", check(busy, 203))
```

```output
at hour 200: {}
at hour 203: {'silence': 'wake someone'}
```

## Say it once

The trouble goes on for six hours. If the watchman reports it every five minutes, that makes 72 messages. After the third, nobody reads them any more, and the fourth might have been about something else. This is called **alert fatigue**, and it is the most common reason why real alarms are overlooked.

So he has a memory. He compares what is wrong now with what was wrong before, and reports only the **changes**:

```python
before = {"slow": "ticket", "drift": "ticket"}
now = {"drift": "ticket", "silence": "wake someone"}
print("starts:", now.keys() - before.keys())
print("ends:  ", before.keys() - now.keys())
```

```output
starts: {'silence'}
ends:   {'slow'}
```

"drift" was there before and still is, so there is nothing to report. You can use `-` with the keys of dictionaries as with sets.

```predict
Q: Which alarm should **not** exist?
- One that goes off only once a year >> Rare is good, if it is right.
+ One for which nobody can do anything >> If the only reaction is "aha", it does not belong on the phone. Every alarm needs an action.
- One that goes off at night >> If something is burning, that is what it is for.
```

```build
=== task
Three things are missing for a good watchman:

1. `check` does not notice silence. If there are no events in the last hour, that is `"wake someone"`.
2. Drift is calculated from a handful of questions. Demand at least 100 in the last day **and** in the week before.
3. `round` reports the same thing again every time. Send `"starts"` only if the problem was not there before.
=== starter
from burn import alarm
from drift import psi
from eventwindows import window

SLO, SLOWEST, DRIFT = 0.95, 8000, 0.2

def check(events: list[dict], now: float) -> dict[str, str]:
    hour, six = window(events, now - 1, now), window(events, now - 6, now)
    day, week = window(events, now - 24, now), window(events, now - 192, now - 24)
    found = {}
    if False:
        found["silence"] = "wake someone"
    if hour["bad"] is not None and six["bad"] is not None:
        found["quality"] = alarm(hour["bad"], six["bad"], SLO)
    if True and psi(week["topics"], day["topics"]) > DRIFT:
        found["drift"] = "ticket"
    if hour["p95"] is not None and hour["p95"] > SLOWEST:
        found["slow"] = "ticket"
    return {name: level for name, level in found.items() if level}

class Watchman:
    def __init__(self, send):
        self.send, self.open = send, {}

    def round(self, events: list[dict], now: float) -> None:
        found = check(events, now)
        for name, level in found.items():
            if True:
                self.send(("starts", name, level))
            elif level == "wake someone" and self.open[name] != level:
                self.send(("gets worse", name, level))
        for name in self.open.keys() - found.keys():
            self.send(("ends", name, None))
        self.open = found
=== lines
if False: :: The whole system is down, there are no bad answers, and the dashboard is green.
if True: :: The same message every five minutes, all night. Next time nobody reads it.
True :: Compares ten questions with thousands. Such a drift is chance.
=== check
All quiet :: check(_ev(), 200) == {}
Bad answers wake someone :: check(_ev(bad=0.9), 200).get("quality") == "wake someone"
Silence is an alarm :: check(_ev(until=198), 200).get("silence") == "wake someone"
New topics make a ticket :: check(_ev(topic="app crash"), 200).get("drift") == "ticket"
Slow answers make a ticket :: check(_ev(ms=9000), 200).get("slow") == "ticket"
Says it once, and says when it is over :: _night() == [("starts", "slow", "ticket"), ("ends", "slow", None)]
Few events make no drift :: "drift" not in check(_ev(topic="app crash")[-90:], 200)
=== helpers
def _ev(bad=0.0, topic="delivery", ms=900, until=200):
    out = []
    for h in range(20, until):
        for i in range(30):
            late = h >= 180
            out.append({"at": h + i / 30, "topic": topic if late and i % 2 else ("delivery" if i % 2 else "billing"), "ms": ms if late else 900, "good": not (late and i < bad * 30)})
    return out
def _night(): sent = []; w = Watchman(sent.append); [w.round(_ev(ms=m), 200) for m in (900, 9000, 9000, 9000, 900, 900)]; return sent
=== hint
`alarm(short, long, slo)` returns `None` when all is well. Keep only the entries that are not `None`.
=== solution
from burn import alarm
from drift import psi
from eventwindows import window

SLO, SLOWEST, DRIFT = 0.95, 8000, 0.2

def check(events: list[dict], now: float) -> dict[str, str]:
    hour, six = window(events, now - 1, now), window(events, now - 6, now)
    day, week = window(events, now - 24, now), window(events, now - 192, now - 24)
    found = {}
    if hour["n"] == 0:
        found["silence"] = "wake someone"
    if hour["bad"] is not None and six["bad"] is not None:
        found["quality"] = alarm(hour["bad"], six["bad"], SLO)
    if min(day["n"], week["n"]) >= 100 and psi(week["topics"], day["topics"]) > DRIFT:
        found["drift"] = "ticket"
    if hour["p95"] is not None and hour["p95"] > SLOWEST:
        found["slow"] = "ticket"
    return {name: level for name, level in found.items() if level}

class Watchman:
    def __init__(self, send):
        self.send, self.open = send, {}

    def round(self, events: list[dict], now: float) -> None:
        found = check(events, now)
        for name, level in found.items():
            if name not in self.open:
                self.send(("starts", name, level))
            elif level == "wake someone" and self.open[name] != level:
                self.send(("gets worse", name, level))
        for name in self.open.keys() - found.keys():
            self.send(("ends", name, None))
        self.open = found
```

## What you have now

A watchman whose phone calls you take seriously, because there are few of them, and each one means something. In the experiment he works for fourteen nights. Compare the number of his rounds with the number of his messages.

He says that something is wrong. The rest is up to you.

```play Fourteen nights as the watchman
look :: Compare the number of rounds with the number of messages. Would you keep your phone on?
pick trouble = none:Nothing happens, change:A bad release, crash:The app crashes for users, down:Everything stops :: On day 9
===
import random, view
from watchman import Watchman
r = random.Random(2); ev = []
for h in range(14 * 24):
    late = 216 <= h < 230
    if trouble == "down" and late: continue
    for i in range(30):
        t = "app crash" if trouble == "crash" and late and r.random() < .5 else r.choice(["billing", "billing", "delivery", "returns"])
        ev.append({"at": h + i / 30, "topic": t, "ms": r.randint(500, 4000), "good": r.random() > (.8 if trouble == "change" and late else .02)})
sent, now = [], [0]
w = Watchman(lambda m: sent.append((now[0], m)))
rounds = 0
for h in range(200, 260):
    now[0] = h; rounds += 1
    w.round([e for e in ev if h - 193 <= e["at"] < h], h)
view.figures([["Rounds", rounds, ""], ["Messages", len(sent), ""]])
view.table(["Day", "Hour", "Message"], [[h // 24, f"{h % 24}:00", f"{m[1]} {m[0]}" + (f" ({m[2]})" if m[2] else "")] for h, m in sent]) if sent else view.say("A quiet two weeks. That is how it should be.", "good")
```
