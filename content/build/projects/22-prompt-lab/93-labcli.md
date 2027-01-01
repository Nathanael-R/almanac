---
title: An eval gate that stops bad prompts
stage: The working program
file: cli.py
gives: One command that says whether a prompt may be shipped
prod: If the new prompt does worse, the program exits with code `1` and CI stops the release. That's all an [[eval-gate]] needs.
deep: prompting#Improve with evidence | evaluation
---
You can compare prompts. In practice, though, somebody changes one on a Friday afternoon, tries it once, and ships it. A **gate** makes the comparison automatic: a new prompt has to be at least as good as the one that is live, or it does not get through.

## Three commands

| Command | What it does |
|---|---|
| `ask 1 think` | asks one question with one variant, for trying things out |
| `compare` | all variants side by side |
| `ship think` | compares a variant with the live one, and decides |

## How a program says no

A human reads the text. A machine reads the exit code: 0 for "good", anything else for "stop". The CI system (short for continuous integration, a server that tests every change) runs `ship` for each change, and if it gets a 1, the change is not published. This is called an [[eval-gate]].

```python
def gate(new, live):
    if new < live:
        print(f"Not shipped: {new:.0%} is worse than {live:.0%}.")
        return 1
    print("Ship it.")
    return 0

print(gate(0.4, 0.8), gate(0.9, 0.8))
```

```output
Not shipped: 40% is worse than 80%.
Ship it.
1 0
```

## Calm answers to wrong input

`ask 99 think` asks for a question that does not exist. `CASES[98]` raises an `IndexError`, `int("x")` a `ValueError`, and an unknown variant a `KeyError`. One `except` can catch several kinds if you put them in a tuple:

```python
def read(text):
    try:
        return [10, 20][int(text)]
    except (IndexError, ValueError) as e:
        return type(e).__name__

print(read("1"), read("7"), read("x"))
```

```output
20 IndexError ValueError
```

```predict
Q: The gate prints "worse than the live prompt" and returns 0. What happens in CI?
- The change is stopped, the message is clear >> CI does not read messages.
+ The change is published >> 0 means success. A gate that never returns anything else is only decoration.
- CI asks a person >> Only if somebody has set that up. The exit code says that everything is fine.
```

```build
=== task
Two lines in `main` are wrong:

1. In `ship`, refuse the new prompt if its share of right answers is lower than that of the live one.
2. At the end, catch all three kinds of errors that wrong input can cause, and print the usage.
=== starter
from pupil import ask
from shelf import version
from trial import CASES, VARIANTS, choose, trial

LIVE, RUNS = "form", 20
USAGE = """python run.py ask NUMBER VARIANT   one question, one way of asking (plain, form, think, long)
python run.py compare              all ways of asking
python run.py ship VARIANT         may it replace the live prompt?"""

def measure(name: str) -> dict:
    return trial({name: VARIANTS[name]}, CASES, ask, RUNS)[0]

def main(argv: list[str]) -> int:
    try:
        match argv:
            case ["ask", number, name]:
                question = CASES[int(number) - 1][0]
                print(ask(f"{question}\n{VARIANTS[name]}"))
            case ["compare"]:
                rows = trial(VARIANTS, CASES, ask, RUNS)
                for r in rows:
                    print(f"{r['name']:6} {r['right']:5.0%}  {r['tokens']:4.0f} tokens")
                print(f"Best value: {choose(rows)['name']}")
            case ["ship", name]:
                new, old = measure(name), measure(LIVE)
                print(f"{name}: {new['right']:.0%} right, {new['tokens']:.0f} tokens. Live: {old['right']:.0%}, {old['tokens']:.0f} tokens.")
                if False:
                    print("Not shipped: it is worse than the live prompt.")
                    return 1
                print(f"Ship it. Version {version(VARIANTS[name])}")
            case _:
                print(USAGE)
                return 2
    except KeyError:
        print(USAGE)
        return 2
    return 0
=== lines
if False: :: Prints the comparison and ships it anyway. A gate that never closes is a decoration.
except KeyError: :: `ask 99 think` ends in a page of red text instead of a sentence.
=== check
Asks one question :: "Answer:" in _out("ask", "1", "think")[1]
Lists every variant :: all(n in _out("compare")[1] for n in VARIANTS)
Lets a better prompt through :: _out("ship", "think")[0] == 0 and version(VARIANTS["think"]) in _out("ship", "think")[1]
Stops a worse one :: _out("ship", "plain")[0] == 1
Explains itself :: [_out()[0], _out("ship", "nothing")[0], _out("ask", "99", "think")[0], _out("ask", "x", "think")[0]] == [2, 2, 2, 2]
=== helpers
import contextlib, io
def _out(*a):
    o = io.StringIO()
    with contextlib.redirect_stdout(o): c = main(list(a))
    return c, o.getvalue()
=== hint
`trial({name: VARIANTS[name]}, CASES, ask, RUNS)[0]` measures a single variant.
=== solution
from pupil import ask
from shelf import version
from trial import CASES, VARIANTS, choose, trial

LIVE, RUNS = "form", 20
USAGE = """python run.py ask NUMBER VARIANT   one question, one way of asking (plain, form, think, long)
python run.py compare              all ways of asking
python run.py ship VARIANT         may it replace the live prompt?"""

def measure(name: str) -> dict:
    return trial({name: VARIANTS[name]}, CASES, ask, RUNS)[0]

def main(argv: list[str]) -> int:
    try:
        match argv:
            case ["ask", number, name]:
                question = CASES[int(number) - 1][0]
                print(ask(f"{question}\n{VARIANTS[name]}"))
            case ["compare"]:
                rows = trial(VARIANTS, CASES, ask, RUNS)
                for r in rows:
                    print(f"{r['name']:6} {r['right']:5.0%}  {r['tokens']:4.0f} tokens")
                print(f"Best value: {choose(rows)['name']}")
            case ["ship", name]:
                new, old = measure(name), measure(LIVE)
                print(f"{name}: {new['right']:.0%} right, {new['tokens']:.0f} tokens. Live: {old['right']:.0%}, {old['tokens']:.0f} tokens.")
                if new["right"] < old["right"]:
                    print("Not shipped: it is worse than the live prompt.")
                    return 1
                print(f"Ship it. Version {version(VARIANTS[name])}")
            case _:
                print(USAGE)
                return 2
    except (KeyError, IndexError, ValueError):
        print(USAGE)
        return 2
    return 0
```

## What you have built

Every important prompt technique as a small function, and a laboratory that says which of them is worth its price. The habit is worth more than the tricks: change one thing, measure, and then decide.

From here on, you know how to compare two versions of anything. In the next project, **Recommendations that learn**, the users themselves do the judging, with their clicks, and that brings a new kind of trap.

```play Run it as your colleagues would
select command = compare, ship think, ship plain, ask 2 think :: python run.py
===
import contextlib, io, view
from cli import main
o = io.StringIO()
with contextlib.redirect_stdout(o): code = main(command.split())
view.message(f"python run.py {command}", o.getvalue(), "good" if code == 0 else "bad"); view.figures([("Exit code", code)])
```

```work Kai, lead
"Marketing wants 'You are a world-class expert' at the top of every prompt. Any objection?"
- "It can't hurt." >> It costs tokens on every call, for ever, and nobody knows whether it helps.
+ "Let's put it in the lab. If it doesn't beat the current one, it stays out." >> No argument about taste, just a number. That ends most prompt debates in five minutes.
- "Prompts are engineering, marketing should stay out." >> They may know the customers best. Let them propose, and let the test decide.
```
