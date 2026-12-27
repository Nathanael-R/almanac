---
title: Wake someone once, for the right reason
stage: The working program
file: watchman.py
gives: Alarms people trust, because each one means something and comes only once
prod: If a team gets forty alarms a day, nobody looks at the forty-first, and that might be the real one. It's called alert fatigue. Only send an alarm if there's something a person can do about it.
deep: observability | incidents
---
Now the watchman makes his round every few minutes. He compares the last hour and the last six hours with the promise, today's topics with last week's, and the slow answers with the limit. And he notices **silence**: no events at all is never good news.

He also has a memory. The same trouble is reported when it begins and when it ends, and not every five minutes in between.

```build
=== task
`check(events, now)` (hours) returns a dict of current problems. `quality`: `alarm(short, long, slo)` on the last 1 and 6 hours, if both have a number. `drift`: `ticket` if `psi` between the last 24 hours and the week before is over 0.2, when both have at least 100 events. `slow`: `ticket` if the p95 of the last hour is over 8,000 ms. `silence`: `wake someone` if the last hour is empty. `Watchman(send).round(events, now)` sends `("starts", name, level)`, `("gets worse", name, level)` and `("ends", name, None)` only on changes.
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
