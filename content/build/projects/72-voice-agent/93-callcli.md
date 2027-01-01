---
title: Replay a recording through it
stage: The working program
file: cli.py
gives: You can test a voice agent without a phone and without talking to yourself
prod: Voice teams keep a [[golden-set]] of difficult recordings: road noise, a crying child, someone reading out digits slowly. They play them all through each new version, so a slower or more impatient one doesn't reach real callers.
deep: evaluation | multimodal
---
How do you test a voice agent? You could call it. Then you change something and call again. But you never pause for exactly the same time twice, and after the fifth call you are tired of it.

So play a **recording** through it. It is the same every time, and a whole call is finished in a fraction of a second, since nobody has to wait for real time.

| Command | What it does |
|---|---|
| `demo FILE` | writes a sample call |
| `parts FILE` | when does somebody speak? |
| `call FILE` | the whole conversation, with all events |

## The recording ends too early

A recording usually stops after the last word of the caller. But your agent needs 600 ms of silence to notice that they have finished, and then it wants to answer. So add ten seconds of silence at the end:

```python
from callflow import Call

for extra in [0, 100]:
    call = Call(lambda turn: "Thanks for calling.")
    levels = [1] * 5 + [0.0] * extra
    print(extra, "pieces of silence:", [e for e in map(call.frame, levels) if e])
```

```output
0 pieces of silence: []
100 pieces of silence: ['heard', 'speaks', 'done']
```

## Measure what the caller feels

The time from `heard` to `speaks`. Go through the events once and remember when the last `heard` was. If a `goes on` comes in between, the caller has continued, and nobody has been waiting:

```python
events = [(1.1, "heard"), (1.6, "speaks"), (4.0, "done"), (6.0, "heard"), (6.2, "goes on")]
since = None
for at, event in events:
    if event == "heard":
        since = at
    elif event == "speaks" and since is not None:
        print("waited", round(at - since, 2), "seconds")
        since = None
    elif event == "goes on":
        since = None
```

```output
waited 0.5 seconds
```

```predict
Q: This measures 0.5 seconds. Does the caller also feel half a second?
- Yes, exactly that >> When does "heard" happen?
+ No, longer, since the 600 ms of silence before it are missing >> For the caller, waiting begins with their last word. For them it was 1.1 seconds. Always ask from where to where somebody has measured.
- No, less, because they do not pay attention >> On the phone, people notice every silence.
```

```build
=== task
1. `simulate` stops with the recording. Append 100 pieces of silence.
2. `main` catches only `KeyError`. A missing file, a file that is not a sound, or one with a wrong format should end with a short text and 1. The errors for this are `OSError`, `ValueError`, `EOFError` and `wave.Error`.
=== starter
import math, wave
from callflow import Call
from listening import speech_parts
from sounds import CALL
from wavin import loudness, write_wav

USAGE = """python run.py demo FILE     write a short phone call as a WAV file
python run.py parts FILE    when does somebody speak?
python run.py call FILE     let the assistant answer it"""

def simulate(levels: list[float], answer, think_ms: int = 500) -> list[tuple[float, str]]:
    call, out = Call(answer, think_ms), []
    for i, loud in enumerate(list(levels), 1):
        event = call.frame(loud)
        if event:
            out.append((i / 10, event))
    return out

def waits(events: list[tuple[float, str]]) -> list[float]:
    out, since = [], None
    for at, event in events:
        if event == "heard":
            since = at
        elif event == "speaks" and since is not None:
            out.append(round(at - since, 2))
            since = None
        elif event == "goes on":
            since = None
    return out

def main(argv: list[str]) -> int:
    try:
        match argv:
            case ["demo", path]:
                samples = [level * 1.4 * math.sin(i * 0.35) for level in CALL for i in range(800)]
                write_wav(path, samples)
                print(f"{len(CALL) / 10:.1f} seconds in {path}")
            case ["parts", path]:
                for a, b in speech_parts(loudness(path)):
                    print(f"{a / 10:.1f} s to {b / 10:.1f} s")
            case ["call", path]:
                events = simulate(loudness(path), lambda n: "Thanks for calling. How can I help?")
                for at, event in events:
                    print(f"{at:5.1f} s  {event}")
                print(f"The caller waited: {waits(events)} s")
            case _:
                print(USAGE)
                return 2
    except KeyError as e:
        print(f"Error: {e}")
        return 1
    return 0
=== lines
list(levels) :: The recording ends with the caller's last word, so the assistant never gets its turn.
except KeyError as e: :: A file that is not a sound ends in a traceback.
=== check
From file to conversation :: [e for _, e in _sim([1] * 5)] == ["heard", "speaks", "done"]
The caller's wait :: waits([(1.1, "heard"), (1.6, "speaks"), (4, "done"), (6, "heard"), (6.2, "goes on")]) == [0.5]
Demo, parts, call :: [c for c, _ in _flow()] == [0, 0, 0] and "speaks" in _flow()[2][1]
Codes :: [_do([])[0], _do(["call", "nope.wav"])[0], _text()] == [2, 1, 1]
=== helpers
import contextlib, io, os, tempfile
def _do(a):
    b = io.StringIO()
    with contextlib.redirect_stdout(b): c = main(a)
    return c, b.getvalue()
def _sim(ls): return simulate(ls, lambda n: "Hello there.", 500)
def _flow(): p = os.path.join(tempfile.mkdtemp(), "a.wav"); return [_do([w, p]) for w in ("demo", "parts", "call")]
def _text():
    p = os.path.join(tempfile.mkdtemp(), "a.wav")
    with open(p, "w") as f: f.write("not a sound")
    return _do(["call", p])[0]
=== hint
Go through the events once and remember the time of the last `heard`. `goes on` clears it.
=== solution
import math, wave
from callflow import Call
from listening import speech_parts
from sounds import CALL
from wavin import loudness, write_wav

USAGE = """python run.py demo FILE     write a short phone call as a WAV file
python run.py parts FILE    when does somebody speak?
python run.py call FILE     let the assistant answer it"""

def simulate(levels: list[float], answer, think_ms: int = 500) -> list[tuple[float, str]]:
    call, out = Call(answer, think_ms), []
    for i, loud in enumerate(list(levels) + [0.0] * 100, 1):
        event = call.frame(loud)
        if event:
            out.append((i / 10, event))
    return out

def waits(events: list[tuple[float, str]]) -> list[float]:
    out, since = [], None
    for at, event in events:
        if event == "heard":
            since = at
        elif event == "speaks" and since is not None:
            out.append(round(at - since, 2))
            since = None
        elif event == "goes on":
            since = None
    return out

def main(argv: list[str]) -> int:
    try:
        match argv:
            case ["demo", path]:
                samples = [level * 1.4 * math.sin(i * 0.35) for level in CALL for i in range(800)]
                write_wav(path, samples)
                print(f"{len(CALL) / 10:.1f} seconds in {path}")
            case ["parts", path]:
                for a, b in speech_parts(loudness(path)):
                    print(f"{a / 10:.1f} s to {b / 10:.1f} s")
            case ["call", path]:
                events = simulate(loudness(path), lambda n: "Thanks for calling. How can I help?")
                for at, event in events:
                    print(f"{at:5.1f} s  {event}")
                print(f"The caller waited: {waits(events)} s")
            case _:
                print(USAGE)
                return 2
    except (OSError, ValueError, EOFError, wave.Error) as e:
        print(f"Error: {e}")
        return 1
    return 0
```

## What you have built

The heart of a voice agent: it listens, knows when it is its turn, answers quickly, and stops when somebody interrupts. And you can test all this without a telephone.

Download the project, record a sentence with a pause in it, and play it through. Then change the patience, and see what happens.

You have now built nearly everything that runs on your own computer. In the next project, **From your laptop to real users**, it goes out into the world, and has to survive there.
