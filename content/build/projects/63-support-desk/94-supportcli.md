---
title: Run the desk
stage: A desk that is open
file: cli.py
gives: A desk you can talk to, with cases that stay
prod: Support teams run simulated customer evaluations right alongside unit tests in CI: if a prompt tweak or policy change causes even one simulated shopper to get an unauthorized refund or miss a handoff, the non-zero exit code blocks deployment.
deep: python-and-services
---
Your support desk now handles lookups, refunds, handoffs, and simulated shoppers. Now it needs one clean command-line entry point that both support leads and automated pipelines can run. It exposes four subcommands: `demo` to watch sample conversations play out, `say` to message the desk as a customer like Ada or Ben, `cases` to inspect tickets waiting for a human colleague, and `test` to run the full suite of simulated customers.

Two small details make this behave like real software instead of a toy script. First, open the SQLite database at `path` instead of memory so escalated cases actually persist between commands. Second, make `test` exit with code `1` whenever any simulated customer fails, so your [[ci-cd]] pipeline stops a bad release cold.

```build
=== task
`main(argv, path)` handles `demo`, `say CUSTOMER TEXT`, `cases` and `test`. `test` returns 1 if a customer failed. Unknown commands print the usage and return 2. `path` is the database file, so cases survive between two calls.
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

```work The numbers look great
Your manager: "The agent resolves 71% of all cases on its own! Can we raise the refund limit to 500 €?"
- "Yes, 71% is excellent." >> "Resolved" often only means that nobody wrote again. Some gave up, some called instead.
+ "First I'd read 50 of the resolved cases, and check how many came back within a week." >> That is the honest number. Then raise the limit in steps and watch the money, because a mistake now costs five times as much.
- "No, never let an agent pay that much." >> There may be good reasons to. The decision needs numbers, not fear.
```
