---
title: The finished tool: suggest, relate, check, measure
stage: The working program
file: cli.py
gives: Four commands that anyone on the editorial team can use
prod: Run `measure` in CI next to your unit tests. If someone changes a ranking weight and the suggestions get worse, you'll see it before your readers do.
deep: embeddings#Other uses | evaluation
---
The editors want to use your work. They do not write Python, so they get a command with four actions:

| Command | Answers the question |
|---|---|
| `for u1` | What should reader u1 see? |
| `like b1` | What do people read along with article b1? |
| `odd 0 0 1 0 0 0` | Does this vector fit into the magazine? |
| `measure` | Is it better than always showing the most read? |

The functions exist already. This lesson is about wrong and unusual input, and the two are not the same.

## Unusual: somebody new

Every reader is unknown on their first visit. So an unknown name is not an error. It means an empty history, and that leads to the favourites. For dictionaries, `get` with a default does exactly this:

```python
readers = {"u1": ["a1", "b2"]}
print(readers.get("u1", []), readers.get("nobody", []))
```

```output
['a1', 'b2'] []
```

## Wrong: half a vector

`odd` needs six numbers. If somebody gives three, Python does not complain, because `zip` stops at the end of the shorter list:

```python
print(list(zip([1, 2, 3], [10, 20])))
```

```output
[(1, 10), (2, 20)]
```

The program would print an answer that means nothing. That is worse than an error, because nobody notices. So check the length yourself and raise a `ValueError` with a helpful sentence. The `except` at the end of `main` prints it.

The pattern `case ["odd", *numbers]` is useful here. The star collects **all** remaining words in a list, however many there are.

```predict
Q: Somebody types `like b9`, and there is no such article. What should happen?
- Show the favourites, as with an unknown reader >> Then the person would believe that these fit to b9.
+ Print a clear error and return 1 >> An unknown reader is normal. An unknown article is a typing mistake, and somebody wants to hear about it.
- Show an empty list >> That would mean that nobody reads anything with it, which is a different statement.
```

```build
=== task
Two lines are wrong:

1. In `for`, treat an unknown reader as somebody without a history.
2. In `odd`, raise the `ValueError` if the number of numbers is not the number of topics.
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

## What you have built

A complete recommender: it knows what a reader likes, adds variety, uses the crowd, welcomes newcomers, and can prove that it is better than a simple list. Run `measure` after every change, and you will see at once whether it helped.

You have worked with vectors and similarity in three projects now. The next one, **Attention, by hand**, shows that the same dot product is also at the heart of the language models themselves.

```play Try the commands
select command = for u1, for nobody, like b1, measure :: python run.py
===
import contextlib, io, view
from cli import main
o = io.StringIO()
with contextlib.redirect_stdout(o): main(command.split())
view.message(f"python run.py {command}", o.getvalue())
```
