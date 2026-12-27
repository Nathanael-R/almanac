---
title: The lab on your command line
stage: The working program
file: cli.py
gives: One command that says which prompt to ship
prod: Returning exit code `1` when a candidate underperforms stops your CI pipeline automatically. That tiny convention is the entire mechanism behind a production [[eval-gate]].
deep: prompting#Improve with evidence | evaluation
---
You now have versioned prompt templates and an experiment runner that measures accuracy alongside token cost. Packaging them into a single command-line tool lets anyone on the team test a prompt idea in seconds: run one question interactively with `ask`, benchmark every candidate side by side with `compare`, or check whether a new draft is safe to deploy with `ship`.

That `ship` command is where discipline turns into automation. Instead of debating prompt wording in pull-request comments, you measure the candidate directly against the live prompt on the same test suite. If it scores worse, the command explains why and exits with code `1` so a CI check can block the change before users ever see it.

```build
=== task
`main` knows `ask NUMBER VARIANT`, `compare`, and `ship VARIANT`. `ship` compares the variant with the live one, `form`. It prints `Ship it.` with the version and returns 0 if the variant is at least as good. Otherwise it prints why and returns 1. Unknown commands, variants or question numbers print the usage and return 2.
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
