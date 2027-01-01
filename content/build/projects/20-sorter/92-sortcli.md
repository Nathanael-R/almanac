---
title: The finished tool: sort, correct, measure
stage: The working program
file: cli.py
gives: A tool that sorts messages and says how good it is
prod: Watch how many messages get passed to a person. If the number climbs, customers are writing about something new, and you need more examples or a new team to handle it.
deep: machine-learning | evaluation
---
You have a classifier, a way to measure it, and a memory for corrections. The finished tool needs three commands: `sort` a message, `correct` a mistake, and `measure` the quality. Behind them are two decisions.

## Decision 1: what happens when nobody is sure?

Here there is no large model to ask, so an unsure message goes to `person`. A message sent to the wrong team may wait for a day. One sent to a person waits for minutes.

There is also a special case at the other end. If an example is nearly the same as the message (similarity 0.95 or more), then somebody has already decided this very question. Take that answer, and do not hold a vote. Otherwise two older neighbours could outvote a fresh correction:

```python
from neighbours import classify

corrected = ([1.0, 0.0], "access")
older = [([0.9, 0.44], "billing"), ([0.9, 0.44], "billing")]
print(classify([1.0, 0.0], [corrected] + older)[0])
```

```output
billing
```

The exact match loses against two neighbours that are merely similar. The person who made the correction would see that nothing has changed.

## Decision 2: what exactly do you measure?

Two numbers belong together:

- **sorted**: which share did not go to a person?
- **right**: of those, which share reached the correct team?

You can always improve one at the cost of the other. A tool that sends everything to a person makes no mistakes and is useless.

Measure the **same function** that the users get. If the test calls `classify` and the users call `route`, you are testing a different program.

```python
results = [("a", "bug", "bug"), ("b", "bug", "person"), ("c", "access", "bug")]
done = [r for r in results if r[2] != "person"]
wrong = [text for text, label, team in done if team != label]
print(f"{len(done)} of {len(results)} sorted, wrong: {wrong}")
```

```output
2 of 3 sorted, wrong: ['c']
```

```predict
Q: You raise the line from 0.6 to 0.9. What happens to the two numbers?
- Both go up >> A stricter line cannot make the tool sort more messages.
+ "Right" goes up and "sorted" goes down >> Fewer messages are sorted automatically, and those are the clearest ones.
- Nothing changes >> Every message with a confidence between 0.6 and 0.9 now goes to a person.
```

```build
=== task
Three lines are wrong. The commands in `main` are finished.

1. In `route`, use the label of the nearest example if its similarity is at least `SAME`.
2. In `route`, return `"person"` as the team if the confidence is below `LINE`.
3. In `measure`, test `route`, not `classify`. It returns the team first.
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

## What you have built

A tool that sorts messages, admits what it does not know, learns from corrections and measures itself, with no large model at all. Watch the share that goes to people. If it rises, customers are writing about something new.

You have now seen several times that a measurement ends an argument. The next project, **Prompt lab**, uses that for the most argued-about topic of all: how to write a good prompt.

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
