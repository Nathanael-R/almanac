---
title: Combine history, retries and streaming in one client
stage: The working program
file: client.py
gives: A chat that streams, retries, stays within its limit and remembers
prod: People often get the retry rule wrong. Once the user has seen the first word, you can't quietly try again, because a second answer would appear after the first.
deep: model-apis | reliability
---
You have `trim`, `call`, `read_stream` and `Session`. Each one works. The `Client` class uses all of them for a single message, and three questions decide whether the whole works too.

## What happens in `send`

| Step | Uses |
|---|---|
| 1. Take the history and add the question | |
| 2. Shorten a copy for the model | `trim` |
| 3. Open the stream and get the first piece, with retries | `call`, `read_stream` |
| 4. Show the remaining pieces as they arrive | |
| 5. Save question and answer | `Session` |

## Question 1: when may you try again?

Before the first word, you may. Nobody has seen anything. After it, you may not, because a second answer would appear behind the first half of the old one. So the first piece is fetched **inside** the retry, and the rest outside.

There is a catch. A generator does nothing until somebody asks it for a value:

```python
def pieces():
    print("(connecting)")
    yield "Hel"
    yield "lo"

stream = pieces()
print("opened")
first = next(stream, "")
print("first piece:", first)
print("the rest:", list(stream))
```

```output
opened
(connecting)
first piece: Hel
the rest: ['lo']
```

`next(stream, "")` fetches one value, or gives `""` if there is none. Look at the order: the connection is made only when the first value is fetched. If you merely open the stream inside the retry, an error appears later, outside of it.

## Question 2: what do you save?

The question and the answer, **together**, when the answer is complete. If the stream breaks, save neither. Otherwise the history would contain a question without an answer.

## Question 3: which history do you keep?

You shorten a **copy** for the model. Your own history stays complete. If you replaced it with the short version, each message would lose a little more.

```predict
Q: The provider is overloaded and answers with 529. The error comes while the first piece is being fetched. What does the user see?
- Half an answer, then a new one >> Nothing had been shown yet, so nothing can be doubled.
+ A slightly longer wait, then the answer >> The first piece is fetched inside `call`, which waits and tries again.
- An error message >> Only if all attempts fail.
```

```build
=== task
Three lines are wrong, one for each question above:

1. In `begin`, fetch the first piece with `next(stream, "")`.
2. Save the question **and** the answer in the session.
3. Add both to `self.messages`. Do not replace the history with the shortened copy.
=== starter
from calling import call
from sse import read_stream
from trimming import trim

def size(message: dict) -> int:
    return len(message["content"].split())

def shorten(messages: list[dict]) -> str:
    said = [m["content"][:60] for m in messages if m["role"] == "user"]
    return "Earlier I said: " + " / ".join(said[:3])

class Client:
    def __init__(self, session, open_stream, sleep, limit: int = 2000):
        self.session, self.open, self.sleep, self.limit = session, open_stream, sleep, limit
        self.messages = session.load()

    def send(self, text: str, show) -> str:
        question = {"role": "user", "content": text}
        asked = trim(self.messages + [question], self.limit, size, shorten)

        def begin():
            stream = read_stream(self.open(asked))
            first = ""
            return first, stream

        first, stream = call(begin, self.sleep)
        parts = [first]
        show(first)
        for piece in stream:
            parts.append(piece)
            show(piece)
        text = "".join(parts)
        self.session.add({"role": "assistant", "content": text})
        self.messages = asked + [{"role": "assistant", "content": text}]
        return text
=== lines
first = "" :: Opening the stream does nothing yet. The error would come with the first piece, outside the retry.
self.session.add({"role": "assistant", "content": text}) :: The question is missing. Tomorrow the model would read answers to nothing.
self.messages = asked + [{"role": "assistant", "content": text}] :: This replaces the full history with the shortened copy. Shorten what you **send**, keep what you **have**.
=== check
It streams and returns the same text :: _chat()[0] == "Nice to meet you, Ada!"
It remembers :: _chat()[1] == "Your name is Ada."
Tomorrow it still remembers :: _tomorrow() == "Your name is Ada."
Busy provider: tries again :: _busy() == ("You asked: hello", 3)
Broken midway: nothing is saved :: _broken() == ("ConnectionError", 0)
A long history is trimmed only for the model :: _long() == (True, 24)
=== helpers
import os, tempfile
from fake_api import ApiError, answer, stream_lines
from sessionfile import Session
def _open(ms): return stream_lines(answer(ms))
def _with(fn, opener=_open, limit=1000):
    with tempfile.TemporaryDirectory() as d:
        p = os.path.join(d, "s.jsonl"); return fn(Client(Session(p), opener, lambda s: None, limit), p)
def _chat():
    def go(c, p): seen = []; a = c.send("Hi, my name is Ada", seen.append); assert "".join(seen) == a; return a, c.send("What is my name?", seen.append)
    return _with(go)
def _tomorrow(): return _with(lambda c, p: (c.send("my name is Ada", str), Client(Session(p), _open, lambda s: None).send("What is my name?", str))[1])
def _busy():
    n = [0]
    def op(ms):
        n[0] += 1
        if n[0] < 3: raise ApiError(529)
        yield from _open(ms)
    return _with(lambda c, p: c.send("hello", str), op), n[0]
def _broken():
    def op(ms): yield from list(_open(ms))[:7]
    def go(c, p):
        try: c.send("hello", str)
        except ConnectionError as e: return type(e).__name__, len(c.session.load())
    return _with(go, op)
def _long():
    most = [0]
    def op(ms): most[0] = max(most[0], sum(len(m["content"].split()) for m in ms)); return _open(ms)
    n = _with(lambda c, p: ([c.send("one two three four five", str) for _ in range(12)], len(c.messages))[1], op, 60); return most[0] <= 60, n
=== hint
Write a small inner function `begin()` that returns `(first, stream)`, and pass it to `call`.
=== solution
from calling import call
from sse import read_stream
from trimming import trim

def size(message: dict) -> int:
    return len(message["content"].split())

def shorten(messages: list[dict]) -> str:
    said = [m["content"][:60] for m in messages if m["role"] == "user"]
    return "Earlier I said: " + " / ".join(said[:3])

class Client:
    def __init__(self, session, open_stream, sleep, limit: int = 2000):
        self.session, self.open, self.sleep, self.limit = session, open_stream, sleep, limit
        self.messages = session.load()

    def send(self, text: str, show) -> str:
        question = {"role": "user", "content": text}
        asked = trim(self.messages + [question], self.limit, size, shorten)

        def begin():
            stream = read_stream(self.open(asked))
            first = next(stream, "")
            return first, stream

        first, stream = call(begin, self.sleep)
        parts = [first]
        show(first)
        for piece in stream:
            parts.append(piece)
            show(piece)
        text = "".join(parts)
        self.session.add(question, {"role": "assistant", "content": text})
        self.messages += [question, {"role": "assistant", "content": text}]
        return text
```

## What you have now

A client with one method, `send`, and everything difficult is hidden behind it. This is how good building blocks look: simple to use, careful inside.

What is missing is a place to type.
