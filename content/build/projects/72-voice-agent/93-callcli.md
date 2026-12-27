---
title: Play a recording through it
stage: The working program
file: cli.py
gives: You can test a voice agent without a phone and without talking to yourself
prod: Production voice teams build a [[golden-set]] of tricky real-world recordings (road noise, a crying child, a slow speaker reading digits) and replay every release against that folder so latency or endpointing regressions never sneak into live phone calls.
deep: evaluation | multimodal
---
Testing a voice agent by calling it yourself over and over is slow, awkward, and impossible to repeat accurately: you never pause for the exact same number of milliseconds twice. Replaying a recorded WAV file through your pipeline 100 ms at a time gives you deterministic, repeatable tests you can run in a split second.

This CLI wraps that workflow into three commands: `demo` writes a sample WAV file, `parts` prints detected speech ranges, and `call` runs the full simulated call and reports how long the caller waited between `heard` and `speaks`. Padding the end with ten seconds of silence ensures the agent still gets to answer after the caller's last word, while catching corrupt or missing files cleanly keeps errors readable.

```build
=== task
`simulate(levels, answer, think_ms)` returns `[(seconds, event)]`, and appends ten seconds of silence, so that the last answer can finish. `waits(events)` returns the seconds from the end of each `heard` to its `speaks`. `main` knows `demo FILE`, `parts FILE` (the stretches of speech) and `call FILE`. Errors 1, usage 2.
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
