---
title: Break it on purpose
stage: Run it for real
file: drill.py
gives: You know how it behaves on a bad day, because you have already had one
prod: Companies call this a **game day**. The simulation comes first, then a test system, and one day, in office hours and with everybody watching, production. What you find is usually not the failure itself but a missing alarm, or a runbook nobody can find.
deep: reliability#Rehearse | reliability#Promise something, then spend it
---
You promise the other teams: "99% of valid requests get an answer". That is an [[slo]]. Before you write it down, find out whether it is true when something breaks.

One question decides everything: which failures count? If a team sends rubbish, your 400 is the **right** answer. If a team is over its budget, 402 is too. Only what is *your* fault uses up your promise.

```build
=== task
`replay` sends `traffic`, a list of `(second, headers, raw)`, through `door`. It sets `clock.now` to each second (from `start`), and returns a list of `(second, status, seconds it took)`. `report` returns `{"valid", "good", "share", "p95", "kept"}`. Valid is every request except 4xx. Good is a 200 within `slow` seconds. `kept` says whether `share >= promise`. Without valid requests the share is 1.0.
=== starter
def replay(door, traffic, clock, start: float = 1_000_000.0) -> list[tuple]:
    out = []
    for second, headers, raw in traffic:
        status, _, _ = door(headers, raw)
        out.append((second, status, clock() - start))
    return out

def report(results: list[tuple], promise: float = 0.99, slow: float = 10.0) -> dict:
    good = sum(status == 200 for _, status, _ in results)
    share = good / len(results)
    times = [t for _, _, t in results]
    return {"valid": len(results), "good": good, "share": share, "p95": sum(times) / len(times), "kept": share >= promise}
=== lines
clock() - start :: Measures from the beginning of the drill, not of this request. And without setting `clock.now`, all requests happen in the same second, so no breaker ever rests.
good / len(results) :: Counts 400 and 402 as your failures. One team with a bug would break your promise. It also ignores speed: an answer after 40 seconds is not a good one.
sum(times) / len(times) :: That is the average. Sort them, and take the one at position `ceil(0.95 * n) - 1`.
=== check
Every request at its own time :: [r[0] for r in _r()] == [0, 5, 60] and [round(r[2], 1) for r in _r()] == [1.5, 1.5, 1.5]
Their mistakes are not ours :: report([(0, 200, 1), (0, 400, 1), (0, 402, 1), (0, 429, 1)])["share"] == 1.0
Our failures are :: report([(0, 200, 1), (0, 503, 1)])["share"] == 0.5
Too slow is not good :: report([(0, 200, 1), (0, 200, 40)])["good"] == 1
p95 is not the average :: report([(0, 200, 1)] * 94 + [(0, 200, 9)] * 6)["p95"] == 9
The promise :: report([(0, 200, 1)] * 99 + [(0, 503, 1)])["kept"] and not report([(0, 200, 1)] * 98 + [(0, 503, 1)] * 2)["kept"]
Nothing valid :: report([(0, 400, 1)])["share"] == 1.0
=== helpers
from world import Clock
def _r():
    c = Clock()
    def door(h, raw): c.sleep(1.5); return 200, {}, {}
    return replay(door, [(0, {}, {}), (5, {}, {}), (60, {}, {})], c)
=== hint
`began = clock.now = start + second`, then the call, then `clock() - began`. Valid: `[r for r in results if not 400 <= r[1] < 500]`.
=== solution
import math

def replay(door, traffic, clock, start: float = 1_000_000.0) -> list[tuple]:
    out = []
    for second, headers, raw in traffic:
        began = clock.now = start + second
        status, _, _ = door(headers, raw)
        out.append((second, status, clock() - began))
    return out

def report(results: list[tuple], promise: float = 0.99, slow: float = 10.0) -> dict:
    valid = [r for r in results if not 400 <= r[1] < 500]
    good = sum(status == 200 and took <= slow for _, status, took in valid)
    share = good / len(valid) if valid else 1.0
    times = sorted(took for _, _, took in valid)
    p95 = times[math.ceil(0.95 * len(times)) - 1] if times else 0.0
    return {"valid": len(valid), "good": good, "share": share, "p95": p95, "kept": share >= promise}
```

```play Game day: your whole gateway, one hour, one disaster
pick what = none:A quiet hour, alpha:Alpha is down for 20 minutes, silent:Alpha accepts requests and never answers, both:Both are down for 2 minutes, key:Our key for Alpha expires, loop:The data team deploys a loop :: The disaster
look :: Read the log lines at the bottom as if you were on call and knew nothing. Could you tell what happened? Which disaster breaks the promise, and could any gateway have kept it?
===
import json, view, world
from drill import replay, report
from gateway import Gateway
from keys import KeyStore
world.calm(); log = []; ks = KeyStore()
g = Gateway(json.dumps({"routes": {"smart": ["alpha-large", "beta-large"], "fast": ["alpha-small", "beta-small"]}, "budgets": {"search": 5, "support": 5, "data": 1}, "per_minute": 20_000}), ks, world.open_db(), world.clock, lambda: 0.5, lambda s: log.append(json.loads(s)))
key = {t: ks.issue(t) for t in ("search", "support", "data")}
at = lambda a, b, x: (lambda now: x if a <= (now - 1_000_000) / 60 < b else None)
if what == "alpha": world.TROUBLE["alpha"] = at(10, 30, 529)
if what == "silent": world.TROUBLE["alpha"] = at(10, 30, "slow")
if what == "both": world.TROUBLE.update(alpha=at(10, 12, 529), beta=at(10, 12, 500))
if what == "key": world.TROUBLE["alpha"] = at(10, 60, 401)
traffic = []
for i in range(360):
    team = ("search", "support", "data")[i % 3]
    traffic.append((i * 10, {"authorization": f"Bearer {key[team]}"}, {"model": "smart" if i % 2 else "fast", "messages": [{"role": "user", "content": f"Question {i}"}], "max_tokens": 200}))
if what == "loop": traffic += [(600 + i, {"authorization": f"Bearer {key['data']}"}, {"model": "smart", "messages": [{"role": "user", "content": "x" * 4000}], "max_tokens": 2000}) for i in range(600)]; traffic.sort(key=lambda x: x[0])
r = report(replay(g.door, traffic, world.clock))
view.figures([("Answered in time", f"{r['share']:.1%}", "good" if r["kept"] else "bad"), ("Promise of 99%", "kept" if r["kept"] else "broken", "good" if r["kept"] else "bad"), ("p95", f"{r['p95']:.1f} s"), ("Refused, by design", len(traffic) - r["valid"])])
def who(l): return (l["model"] or "refused").split("-")[0] if l["status"] < 500 else "error"
mins = [[who(l) for l in log if m <= (l["at"] - 1_000_000) / 60 < m + 1] for m in range(60)]
lanes = []
for name, tone in (("alpha", "good"), ("beta", ""), ("refused", ""), ("error", "bad")):
    a = None
    for m in range(61):
        on = m < 60 and name in mins[m]
        if on and a is None: a = m
        if not on and a is not None: lanes.append((name, a, m, "", tone)); a = None
view.lanes(lanes, "Who answered, over the hour", 60)
odd = [l for l in log if l["failed"] or l["status"] != 200] or log
view.table(["Minute", "Team", "Status", "Code", "Model", "Failed first", "ms"], [(round((l["at"] - 1_000_000) / 60, 1), l["team"], l["status"], l["code"] or "", l["model"] or "", ", ".join(l["failed"] or []), l["ms"]) for l in odd[:6]], "The first unusual log lines" if odd is not log else "The first log lines")
```

You started with a list of ways to fail, and ended by causing them one after another. That is the whole job of a platform team, in 23 files.
