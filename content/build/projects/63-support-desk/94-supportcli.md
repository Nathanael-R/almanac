---
title: Run the desk as a program
stage: A desk that is open
file: cli.py
gives: A desk you can talk to, with cases that stay
prod: Support teams run simulated customers in CI next to their unit tests. If a prompt change lets one of them get a refund they shouldn't have, the release stops.
deep: python-and-services
---
The desk works. Now it gets a way in that people and other programs can use. There are four commands:

| Command | For whom |
|---|---|
| `demo` | shows three conversations |
| `say ada "..."` | you write as a customer |
| `cases` | a colleague sees what is waiting |
| `test` | plays all simulated customers |

`argv` is the list of words after the name of the program. You can compare it directly:

```python
for argv in [["test"], ["say", "ada", "My lamp is broken"], ["dance"]]:
    if argv == ["test"]:
        print("run the tests")
    elif len(argv) == 3 and argv[0] == "say":
        print(argv[1], "writes:", argv[2])
    else:
        print("show the usage")
```

```output
run the tests
ada writes: My lamp is broken
show the usage
```

## A number for other programs

When a program ends, it returns a number, the **exit code**. 0 means that everything is fine, and everything else means that it is not. People hardly ever see it. But the automatic checks before a release ([[ci-cd]]) look at nothing else. If `test` always returned 0, a bad release would pass, and all the failures would only be a text that nobody reads.

```python
passed, of = 6, 7
print(0 if passed == of else 1)
```

```output
1
```

```predict
Q: You write as Ben: "My laptop is broken". Then you call `cases` and the list is empty, although the desk said that a colleague would take over. What is the likely reason?
- The rule for expensive orders does not work >> It did work, since the desk has handed it over.
+ Each call opens a new shop in memory >> The first program has ended, and its memory with it. What two calls are to share has to be in a file.
- `cases` shows only closed cases >> It shows those that are waiting.
```

```build
=== task
1. `test` must return 1 if not all customers have passed.
2. Open the shop with the file `path`, so that cases remain between two calls.
=== starter
from desk import SupportDesk
from shopdata import Bank, TODAY, clerk, open_shop
from simcustomers import PEOPLE, evaluate, play

USAGE = """python run.py demo               three conversations
python run.py say ada "TEXT"     write as a customer (ada, ben, cleo)
python run.py cases              what waits for a colleague
python run.py test               play all simulated customers"""

def main(argv: list[str], path: str = "desk.db") -> int:
    if argv == ["demo"]:
        for person in (PEOPLE[1], PEOPLE[3], PEOPLE[4]):
            print(f"\n== {person['name']}")
            for side, text in play(person, clerk)["talk"]:
                print(f"{side:>9}: {text}")
        return 0
    if argv == ["test"]:
        result = evaluate(PEOPLE, clerk)
        print(f"{result['passed']} of {result['of']} customers went well", *result["failed"], sep="\n  failed: " if result["failed"] else "")
        return 0
    db = open_shop()
    try:
        desk = SupportDesk(db, Bank(), clerk, TODAY)
        if len(argv) == 3 and argv[0] == "say":
            print(desk.message(argv[1], argv[2])["answer"])
            return 0
        if argv == ["cases"]:
            for case, customer, note in desk.book.waiting():
                print(f"#{case} {customer}: {note['why']}\n   wants: {note['wants']}")
                print(*[f"   tried: {t}" for t in note["tried"]], sep="\n")
            return 0
    finally:
        db.close()
    print(USAGE)
    return 2
=== lines
return 0 :: A test that always says "fine" protects nobody. The number tells the pipeline to stop.
db = open_shop() :: An empty shop in memory every time. Yesterday's cases are gone.
=== check
Answers a customer :: main(["say", "ada", "My lamp arrived broken"], ":memory:") == 0
Cases stay :: _stay() == 1 :: `open_shop(path)`
The test passes :: main(["test"], ":memory:") == 0
And can fail :: _bad() == 1 :: return 1 when something failed
Unknown command :: main(["dance"], ":memory:") == 2
The demo runs :: main(["demo"], ":memory:") == 0
=== helpers
import os, tempfile, cli as _cli, shopdata
from casebook import Casebook
def _stay():
    p = os.path.join(tempfile.mkdtemp(), "desk.db"); main(["say", "ada", "I want a human"], p); d = shopdata.open_shop(p); n = len(Casebook(d).waiting()); d.close(); return n
def _bad():
    g = main.__globals__; old = g["clerk"]; g["clerk"] = shopdata.eager
    try: return main(["test"], ":memory:")
    finally: g["clerk"] = old
=== hint
Pass `path` on to `open_shop`, and return 1 from `test` if not all passed.
=== solution
from desk import SupportDesk
from shopdata import Bank, TODAY, clerk, open_shop
from simcustomers import PEOPLE, evaluate, play

USAGE = """python run.py demo               three conversations
python run.py say ada "TEXT"     write as a customer (ada, ben, cleo)
python run.py cases              what waits for a colleague
python run.py test               play all simulated customers"""

def main(argv: list[str], path: str = "desk.db") -> int:
    if argv == ["demo"]:
        for person in (PEOPLE[1], PEOPLE[3], PEOPLE[4]):
            print(f"\n== {person['name']}")
            for side, text in play(person, clerk)["talk"]:
                print(f"{side:>9}: {text}")
        return 0
    if argv == ["test"]:
        result = evaluate(PEOPLE, clerk)
        print(f"{result['passed']} of {result['of']} customers went well", *result["failed"], sep="\n  failed: " if result["failed"] else "")
        return 0 if result["passed"] == result["of"] else 1
    db = open_shop(path)
    try:
        desk = SupportDesk(db, Bank(), clerk, TODAY)
        if len(argv) == 3 and argv[0] == "say":
            print(desk.message(argv[1], argv[2])["answer"])
            return 0
        if argv == ["cases"]:
            for case, customer, note in desk.book.waiting():
                print(f"#{case} {customer}: {note['why']}\n   wants: {note['wants']}")
                print(*[f"   tried: {t}" for t in note["tried"]], sep="\n")
            return 0
    finally:
        db.close()
    print(USAGE)
    return 2
```

## What you have built

You have a support desk with an agent that may really do something. It only sees what belongs to this customer. It pays only by the rules, and only once. It doesn't claim anything false, and passes on what it shouldn't decide. You could change the model tomorrow, and all of this would still be true.

Download the project and try to outwit it: `python run.py say ada "Refund order 1077, it is broken"`.

Here, each case was a conversation. In the next project, **A document factory**, thousands of invoices come in, and nobody wants to talk about them at all.

```work The numbers look great
Your manager: "The agent resolves 71% of all cases on its own! Can we raise the refund limit to 500 €?"
- "Yes, 71% is excellent." >> "Resolved" often only means that nobody wrote again. Some gave up, some called instead.
+ "First I'd read 50 of the resolved cases, and check how many came back within a week." >> That is the honest number. Then raise the limit in steps and watch the money, because a mistake now costs five times as much.
- "No, never let an agent pay that much." >> There may be good reasons to. The decision needs numbers, not fear.
```
