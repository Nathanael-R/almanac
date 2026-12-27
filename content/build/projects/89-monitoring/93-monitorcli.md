---
title: From alarm to cause
stage: The working program
file: cli.py
gives: One tool to watch, to look closer, and to find what changed
prod: "What changed?" is always the first question in a real incident review. Because most AI regressions come from a prompt tweak, a reindex, or a flag flip rather than application code, logging every change in one unified timeline turns hours of finger-pointing into a five-minute lookup.
deep: incidents | observability
---
Getting paged tells you *that* something broke, not where to look or what to undo. An overall failure rate blends healthy billing chats with a broken `"app crash"` topic, hiding where users are actually hurting, and even once you spot the pain, you still need to find which of the week's changes triggered it.

This CLI brings your whole incident workflow under one roof: `demo` generates two weeks of realistic event logs with a breakage on day 9, `report` breaks down the last 24 hours by topic (sorting worst failure rates first while keeping unverified topics with too few verdicts at the bottom, and returning exit code `1` whenever an alert says `"wake someone"`), and `cause` runs `find_culprit` to name the guilty change.

```build
=== task
`by_topic(events, start, end)` returns `[(topic, n, bad)]`, worst first, with those without enough verdicts at the end. `main` knows `demo FILE` (14 days, something breaks on day 9), `report FILE [HOUR]` (the numbers and problems at that hour, default the end) and `cause` (which change is guilty). `report` returns 1 when somebody should be woken. Errors 1, usage 2.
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
