---
title: From the alarm to the cause
stage: The working program
file: cli.py
gives: One tool to watch, to look closer, and to find what changed
prod: The first thing anyone asks in an incident is "What changed?" With AI it's often a prompt, a reindex or a flag, and none of those show up in the code history. Keep them all on one timeline and you can answer in five minutes.
deep: incidents | observability
---
Your phone wakes you: "quality, wake someone". You sit in front of the computer, half asleep. What helps you now is a single tool that you already know:

| Command | The question it answers |
|---|---|
| `report FILE [HOUR]` | How bad is it, and **where**? |
| `cause` | **Which change** did it? |
| `demo FILE` | writes two weeks of sample events |

## Where does it hurt?

"80% bad" over everything does not help you much. Divide it by topic:

```python
from cli import by_topic, sample_events

events = sample_events()
print("day 5: ", [(t, f"{bad:.0%}") for t, n, bad in by_topic(events, 4 * 24, 5 * 24) if n])
print("day 11:", [(t, f"{bad:.0%}") for t, n, bad in by_topic(events, 10 * 24, 11 * 24) if n])
```

```output
day 5:  [('billing', '3%'), ('returns', '2%'), ('account', '1%'), ('delivery', '1%')]
day 11: [('app crash', '95%'), ('account', '77%'), ('returns', '73%'), ('delivery', '72%'), ('billing', '68%')]
```

Now you see two things at once: there is a new topic, "app crash", for which nearly every answer is bad, **and** all the other topics have become worse as well. So there are two causes. With one single number you would have fixed one of them, and wondered.

## Put those not checked at the end

Some topics have too few verdicts, so `bad` is `None`. When sorting, they must not look like perfect ones:

```python
rows = [("rare", 3, None), ("billing", 80, 0.10), ("crash", 50, 0.95), ("new", 80, 0.0)]
print([r[0] for r in sorted(rows, key=lambda r: -(r[2] or 0))])
print([r[0] for r in sorted(rows, key=lambda r: (r[2] is None, -(r[2] or 0)))])
```

```output
['crash', 'billing', 'rare', 'new']
['crash', 'billing', 'new', 'rare']
```

In the first list, "rare" stands before "new", as if both were known to be good. In the second, a pair is used for sorting: first those with a verdict (`False` comes before `True`), and within them the worst first.

```predict
Q: You have found the guilty change at 3:20 and switched it off. The numbers are good again. What is still missing?
- Nothing, back to bed >> For tonight, yes. And next month, when it happens again?
+ Tomorrow: write down how you noticed it, and how you could have noticed it earlier >> And without looking for somebody to blame. Out of this comes a new test, or a new alarm. This is how systems get better.
- Find out who made the change >> Then next time nobody will tell you what they changed.
```

```build
=== task
1. In `by_topic`, topics without enough verdicts look like perfect ones. Put them at the end.
2. `report` always returns 0. If one of the problems has the level `"wake someone"`, it must be 1.
=== starter
import json, random
from bisect_change import find_culprit
from eventwindows import parse_events, window
from history import CHANGES, NEW, OLD, quality
from watchman import check

USAGE = """python run.py demo FILE            write two weeks of events
python run.py report FILE [HOUR]   how are we doing, and where does it hurt?
python run.py cause                which change is guilty?"""

def by_topic(events: list[dict], start: float, end: float) -> list[tuple[str, int, float | None]]:
    out = []
    for topic in {e["topic"] for e in events}:
        w = window([e for e in events if e["topic"] == topic], start, end)
        out.append((topic, w["n"], w["bad"]))
    return sorted(out, key=lambda t: -(t[2] or 0))

def sample_events() -> list[dict]:
    r, out = random.Random(1), []
    for hour in range(14 * 24):
        broken = hour >= 9 * 24
        mix = NEW if broken else OLD
        for topic in r.choices(list(mix), list(mix.values()), k=60):
            fails = 0.95 if topic == "app crash" else 0.75 if broken else 0.02
            out.append({"at": hour + r.random(), "topic": topic, "ms": r.randint(400, 5000), "good": r.random() > fails})
    return sorted(out, key=lambda e: e["at"])

def main(argv: list[str]) -> int:
    try:
        match argv:
            case ["demo", path]:
                events = sample_events()
                with open(path, "w", encoding="utf-8") as f:
                    f.writelines(json.dumps(e) + "\n" for e in events)
                print(f"{len(events)} events in {path}")
            case ["report", path, *at] if len(at) < 2:
                with open(path, encoding="utf-8") as f:
                    events, broken = parse_events(f)
                now = float(at[0]) if at else max(e["at"] for e in events) + 0.01
                problems, w = check(events, now), window(events, now - 24, now)
                print(f"Last 24 hours: {w['n']} answers, {w['bad'] or 0:.0%} bad, p95 {w['p95']} ms, {broken} unreadable lines")
                for name, level in problems.items():
                    print(f"  {name}: {level}")
                for topic, n, bad in by_topic(events, now - 24, now):
                    print(f"  {topic:10} {n:5}  {'too few checked' if bad is None else f'{bad:.0%} bad'}")
                return 0
            case ["cause"]:
                culprit, runs = find_culprit(CHANGES, lambda active: quality(active) > 0.85)
                print(f"Guilty: {culprit}. Found with {runs} test runs for {len(CHANGES)} changes.")
            case _:
                print(USAGE)
                return 2
    except (OSError, ValueError) as e:
        print(f"Error: {e}")
        return 1
    return 0
=== lines
key=lambda t: -(t[2] or 0) :: Topics nobody has checked look the same as perfect ones.
return 0 :: The script around it never learns that something is wrong.
=== check
Worst topic first :: [t[0] for t in by_topic(_ev(), 0, 100)] == ["crash", "billing", "rare"]
A healthy day and a bad one :: _run(["demo", "e"], ["report", "e", "200"], ["report", "e", "240"]) == [0, 0, 1]
Finds the guilty change :: "reranker" in _text(["cause"])
Codes :: _run([], ["report", "nope"]) == [2, 1]
=== helpers
import contextlib, io, os, tempfile
def _ev(): return [{"at": 1, "topic": t, "ms": 1, "good": g} for t, g, n in (("billing", True, 30), ("crash", False, 15), ("crash", True, 15), ("rare", None, 5)) for _ in range(n)]
def _run(*calls):
    here = os.getcwd(); os.chdir(tempfile.mkdtemp())
    try:
        with contextlib.redirect_stdout(io.StringIO()): return [main(a) for a in calls]
    finally: os.chdir(here)
def _text(a):
    b = io.StringIO()
    with contextlib.redirect_stdout(b): main(a)
    return b.getvalue()
=== hint
Call `window` once per topic, with only the events of that topic.
=== solution
import json, random
from bisect_change import find_culprit
from eventwindows import parse_events, window
from history import CHANGES, NEW, OLD, quality
from watchman import check

USAGE = """python run.py demo FILE            write two weeks of events
python run.py report FILE [HOUR]   how are we doing, and where does it hurt?
python run.py cause                which change is guilty?"""

def by_topic(events: list[dict], start: float, end: float) -> list[tuple[str, int, float | None]]:
    out = []
    for topic in {e["topic"] for e in events}:
        w = window([e for e in events if e["topic"] == topic], start, end)
        out.append((topic, w["n"], w["bad"]))
    return sorted(out, key=lambda t: (t[2] is None, -(t[2] or 0)))

def sample_events() -> list[dict]:
    r, out = random.Random(1), []
    for hour in range(14 * 24):
        broken = hour >= 9 * 24
        mix = NEW if broken else OLD
        for topic in r.choices(list(mix), list(mix.values()), k=60):
            fails = 0.95 if topic == "app crash" else 0.75 if broken else 0.02
            out.append({"at": hour + r.random(), "topic": topic, "ms": r.randint(400, 5000), "good": r.random() > fails})
    return sorted(out, key=lambda e: e["at"])

def main(argv: list[str]) -> int:
    try:
        match argv:
            case ["demo", path]:
                events = sample_events()
                with open(path, "w", encoding="utf-8") as f:
                    f.writelines(json.dumps(e) + "\n" for e in events)
                print(f"{len(events)} events in {path}")
            case ["report", path, *at] if len(at) < 2:
                with open(path, encoding="utf-8") as f:
                    events, broken = parse_events(f)
                now = float(at[0]) if at else max(e["at"] for e in events) + 0.01
                problems, w = check(events, now), window(events, now - 24, now)
                print(f"Last 24 hours: {w['n']} answers, {w['bad'] or 0:.0%} bad, p95 {w['p95']} ms, {broken} unreadable lines")
                for name, level in problems.items():
                    print(f"  {name}: {level}")
                for topic, n, bad in by_topic(events, now - 24, now):
                    print(f"  {topic:10} {n:5}  {'too few checked' if bad is None else f'{bad:.0%} bad'}")
                return 1 if "wake someone" in problems.values() else 0
            case ["cause"]:
                culprit, runs = find_culprit(CHANGES, lambda active: quality(active) > 0.85)
                print(f"Guilty: {culprit}. Found with {runs} test runs for {len(CHANGES)} changes.")
            case _:
                print(USAGE)
                return 2
    except (OSError, ValueError) as e:
        print(f"Error: {e}")
        return 1
    return 0
```

## What you have built

You have built a watchman for AI systems. It measures what the unlucky ones feel. It notices when the world changes. It only calls when it matters. And it leads you from the alarm to the cause.

Download the project. Run `demo`, then `report` for hour 200 and for hour 240, and then `cause`.

One project is left. In it, everything that you have learned comes together, and this time not for one company, but for a hundred: **a platform for many customers**.
