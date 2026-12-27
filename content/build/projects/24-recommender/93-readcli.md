---
title: The magazine's front desk
stage: The working program
file: cli.py
gives: Suggestions, related articles, a check for strangers and a score, from one program
prod: Run `measure` right next to your unit tests in CI. When someone tweaks a ranking weight or diversity trade-off, that single offline score catches a drop in quality long before readers notice it.
deep: embeddings#Other uses | evaluation
---
Every hard piece of your magazine recommender (taste profiles, co-reading counts, reciprocal rank fusion, oddity detection, and offline replay) already lives in its own module. Now you put a tidy front desk in front of them: four thin command-line actions (`for`, `like`, `odd`, and `measure`) that turn those functions into a single program anyone on the editorial team can run.

Notice how a clean CLI handles edge cases gracefully instead of crashing with stack traces. A brand-new reader name like `nobody` is not an error: every visitor starts unknown and deserves your starter favourites. By contrast, a typo in an article ID or passing three numbers where six topic scores are required should fail cleanly with one clear `Error:` message and exit code `1`.

```build
=== task
`main` knows `for READER` (suggestions with titles), `like ARTICLE` (what is read with it), `odd N N N N N N` (six numbers: is this vector unlike the rest?) and `measure`. An unknown reader is a newcomer, not an error. An unknown article or a wrong number of numbers prints a sentence and returns 1. Anything else prints the usage and returns 2.
=== starter
from library import READERS, TITLES, TOPICS, VECTORS, unit
from odd import loneliness, usual_line
from replay import most_read, replay
from suggest import suggest
from together import also_read

USAGE = """python run.py for READER       five suggestions (try u1 to u80, or your own name)
python run.py like ARTICLE     what people read along with it (a1 to f4)
python run.py odd N N N N N N  does this vector belong here?
python run.py measure          better than always showing the most read?"""

def main(argv: list[str]) -> int:
    others = list(READERS.values())
    try:
        match argv:
            case ["for", name]:
                for key in suggest(READERS[name], others):
                    print(f"{key}  {TITLES[key]}")
            case ["like", item]:
                if item not in TITLES:
                    raise ValueError(f"No article called {item}")
                for key, score in also_read(item, others):
                    print(f"{key}  {TITLES[key]} ({score:.2f})")
            case ["odd", *numbers]:
                if False:
                    raise ValueError(f"Give {len(TOPICS)} numbers, one each for {', '.join(TOPICS)}")
                known = list(VECTORS.values())
                strange = loneliness(unit([float(n) for n in numbers]), known) > usual_line(known)
                print("This is unlike the rest. A person should look." if strange else "This fits.")
            case ["measure"]:
                print(f"Yours: {replay(READERS, suggest):.0%}. Always the most read: {replay(READERS, most_read):.0%}.")
            case _:
                print(USAGE)
                return 2
    except ValueError as e:
        print(f"Error: {e}")
        return 1
    return 0
=== lines
READERS[name] :: Everybody is unknown on their first visit. They should see favourites and no stack trace.
if False: :: `zip` silently drops what does not fit. Three numbers give an answer that means nothing.
=== check
Suggests for a reader :: len(_out("for", "u1")[1].strip().split("\n")) == 5
Welcomes a stranger :: _out("for", "nobody")[0] == 0
Shows related ones :: _out("like", "b1")[0] == 0 and _out("like", "zz")[0] == 1
Spots the odd one :: "unlike" in _out("odd", "1", "-1", "1", "-1", "1", "-1")[1] and "fits" in _out("odd", "0", "0", "0", "0", "0", "1")[1]
Refuses half a vector :: _out("odd", "1", "0")[0] == 1
Measures and explains :: "%" in _out("measure")[1] and _out()[0] == 2
=== helpers
import contextlib, io
def _out(*a):
    o = io.StringIO()
    with contextlib.redirect_stdout(o): c = main(list(a))
    return c, o.getvalue()
=== hint
Raise `ValueError` with a good sentence and catch it in one place.
=== solution
from library import READERS, TITLES, TOPICS, VECTORS, unit
from odd import loneliness, usual_line
from replay import most_read, replay
from suggest import suggest
from together import also_read

USAGE = """python run.py for READER       five suggestions (try u1 to u80, or your own name)
python run.py like ARTICLE     what people read along with it (a1 to f4)
python run.py odd N N N N N N  does this vector belong here?
python run.py measure          better than always showing the most read?"""

def main(argv: list[str]) -> int:
    others = list(READERS.values())
    try:
        match argv:
            case ["for", name]:
                for key in suggest(READERS.get(name, []), others):
                    print(f"{key}  {TITLES[key]}")
            case ["like", item]:
                if item not in TITLES:
                    raise ValueError(f"No article called {item}")
                for key, score in also_read(item, others):
                    print(f"{key}  {TITLES[key]} ({score:.2f})")
            case ["odd", *numbers]:
                if len(numbers) != len(TOPICS):
                    raise ValueError(f"Give {len(TOPICS)} numbers, one each for {', '.join(TOPICS)}")
                known = list(VECTORS.values())
                strange = loneliness(unit([float(n) for n in numbers]), known) > usual_line(known)
                print("This is unlike the rest. A person should look." if strange else "This fits.")
            case ["measure"]:
                print(f"Yours: {replay(READERS, suggest):.0%}. Always the most read: {replay(READERS, most_read):.0%}.")
            case _:
                print(USAGE)
                return 2
    except ValueError as e:
        print(f"Error: {e}")
        return 1
    return 0
```

```play Try the commands
select command = for u1, for nobody, like b1, measure :: python run.py
===
import contextlib, io, view
from cli import main
o = io.StringIO()
with contextlib.redirect_stdout(o): main(command.split())
view.message(f"python run.py {command}", o.getvalue())
```
