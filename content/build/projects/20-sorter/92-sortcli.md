---
title: Sort, correct, measure
stage: The working program
file: cli.py
gives: A finished tool that sorts messages and says how good it is
prod: Watch how many messages get passed to a person. If the number climbs, customers are writing about something new, and you need more examples or a new team to handle it.
deep: machine-learning | evaluation
---
The last decision is where to draw the line between "sort it" and "ask a person". Below the line the tool must admit it does not know. A message sent to the wrong team waits a day. A message sent to a person waits minutes.

```build
=== task
`route(examples, text)` returns `(team, confidence)`. If one example is nearly the same (0.95 or more), take its team: somebody has already decided this. Otherwise ask `classify`, with team `person` below `LINE`. `measure(examples, cases)` returns `right` (share of sorted messages with the correct team), `sorted` (share that did not go to a person) and `wrong` (a list of texts). `main` knows `sort TEXT`, `correct TEXT TEAM NAME` and `measure`.
=== starter
from feedback import Examples
from neighbours import classify
from tickets import TEST, TRAIN, embed

LINE, SAME = 0.6, 0.95
USAGE = """python run.py sort TEXT                which team gets this message?
python run.py correct TEXT TEAM NAME   teach it the right team
python run.py measure                  how good is it?"""

def route(examples: Examples, text: str) -> tuple[str, float]:
    vector, known = examples.embed(text), examples.vectors()
    near, label = max((sum(a * b for a, b in zip(vector, v)), l) for v, l in known)
    if False:
        return label, near
    team, sure = classify(vector, known)
    return team, sure

def measure(examples: Examples, cases: list[tuple[str, str]]) -> dict:
    results = [(text, label, classify(examples.embed(text), examples.vectors())[0]) for text, label in cases]
    done = [r for r in results if r[2] != "person"]
    wrong = [text for text, label, team in done if team != label]
    return {"right": 1 - len(wrong) / len(done) if done else 1.0, "sorted": len(done) / len(cases), "wrong": wrong}

def main(argv: list[str]) -> int:
    examples = Examples("corrections.jsonl", TRAIN, embed)
    try:
        match argv:
            case ["sort", text]:
                team, sure = route(examples, text)
                print(f"{team} ({sure:.0%} sure)")
            case ["correct", text, team, name]:
                examples.add(text, team, name)
                print("Learned.")
            case ["measure"]:
                m = measure(examples, TEST)
                print(f"{m['sorted']:.0%} sorted, {m['right']:.0%} of them right. Wrong: {'; '.join(m['wrong']) or 'none'}")
            case _:
                print(USAGE)
                return 2
    except (OSError, ValueError) as e:
        print(f"Error: {e}")
        return 1
    return 0
=== lines
if False: :: A correction is outvoted by two older examples, and the person who made it sees nothing change.
return team, sure :: Sends "do you have an office in Lagos" to some team, because one of them is always nearest.
[(text, label, classify(examples.embed(text), examples.vectors())[0]) for text, label in cases] :: Measures something else than what you ship. Test the same function that users meet.
=== check
Sorts a clear message :: route(_e(), "why was my card charged twice")[0] == "billing"
Admits when it does not know :: route(_e(), "do you have an office in Lagos")[0] == "person"
Measures what it does :: 0.5 <= measure(_e(), TEST[:8])["sorted"] <= 1 and measure(_e(), TEST[:8])["right"] >= 0.85
Only strangers go to a person :: measure(_e(), TEST[8:])["sorted"] == 0
A correction helps the next one :: _teach() == ("person", "access")
Usage and errors :: [main([]), main(["correct", "hi", "nobody", "ada"])] == [2, 1]
=== helpers
import tempfile
def _e(p="no-such-file"): return Examples(p, TRAIN, embed)
def _teach():
    with tempfile.TemporaryDirectory() as d:
        e = _e(d + "/f"); a = route(e, "opening hours of the Lagos office")[0]; e.add("opening hours of the Lagos office", "access", "ada"); return a, route(e, "opening hours of the Lagos office?")[0]
=== hint
`classify(vector, examples)` from the first part returns the team and the confidence.
=== solution
from feedback import Examples
from neighbours import classify
from tickets import TEST, TRAIN, embed

LINE, SAME = 0.6, 0.95
USAGE = """python run.py sort TEXT                which team gets this message?
python run.py correct TEXT TEAM NAME   teach it the right team
python run.py measure                  how good is it?"""

def route(examples: Examples, text: str) -> tuple[str, float]:
    vector, known = examples.embed(text), examples.vectors()
    near, label = max((sum(a * b for a, b in zip(vector, v)), l) for v, l in known)
    if near >= SAME:
        return label, near
    team, sure = classify(vector, known)
    return (team if sure >= LINE else "person"), sure

def measure(examples: Examples, cases: list[tuple[str, str]]) -> dict:
    results = [(text, label, route(examples, text)[0]) for text, label in cases]
    done = [r for r in results if r[2] != "person"]
    wrong = [text for text, label, team in done if team != label]
    return {"right": 1 - len(wrong) / len(done) if done else 1.0, "sorted": len(done) / len(cases), "wrong": wrong}

def main(argv: list[str]) -> int:
    examples = Examples("corrections.jsonl", TRAIN, embed)
    try:
        match argv:
            case ["sort", text]:
                team, sure = route(examples, text)
                print(f"{team} ({sure:.0%} sure)")
            case ["correct", text, team, name]:
                examples.add(text, team, name)
                print("Learned.")
            case ["measure"]:
                m = measure(examples, TEST)
                print(f"{m['sorted']:.0%} sorted, {m['right']:.0%} of them right. Wrong: {'; '.join(m['wrong']) or 'none'}")
            case _:
                print(USAGE)
                return 2
    except (OSError, ValueError) as e:
        print(f"Error: {e}")
        return 1
    return 0
```

```play Where should the line be?
look :: Move the line up. The mistakes disappear, and so does the usefulness. Which row would you defend in a meeting?
pick cases = all:All messages, known:Only messages for a team :: Test with
===
import cli, view
from feedback import Examples
from tickets import TRAIN, TEST, embed
e = Examples("none", TRAIN, embed)
use = TEST if cases == "all" else TEST[:8]
rows = []
for line in (0.0, 0.3, 0.6, 0.9, 0.95, 0.999):
    cli.LINE = line; m = cli.measure(e, use)
    rows.append([f"{line:.3f}", f"{m['sorted']:.0%}", f"{m['right']:.0%}", len(m["wrong"])])
view.table(["Line", "Sorted by itself", "Of those right", "Wrong team"], rows)
```
