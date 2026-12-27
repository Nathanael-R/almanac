---
title: All parts in one client
stage: The working program
file: client.py
gives: A chat that streams, retries, stays within its limit and remembers
prod: People often get the retry rule wrong. Once the user has seen the first word, you can't quietly try again, because a second answer would appear after the first.
deep: model-apis | reliability
---
`trim`, `call`, `read_stream` and `Session` meet here. The interesting question is **when a retry is allowed**: before the first word yes, after it no. So the first word is fetched inside `call`, and the rest outside.

A second rule: save the question and the answer **together**, once the answer is complete. A history that ends with a question without an answer is refused by many providers.

```build
=== task
`send(text, show)` builds the history, trims a copy of it for the model, opens the stream with retries until the first piece, passes every piece to `show`, saves both messages, and returns the whole answer. If the stream breaks midway, the error goes to the caller and nothing is saved.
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
first = "" :: Opening a stream does nothing yet. The error comes with the first word, which is now outside the retry.
self.session.add({"role": "assistant", "content": text}) :: The question is missing, so tomorrow the model reads answers to nothing.
self.messages = asked + [{"role": "assistant", "content": text}] :: Replaces the real history by the shortened copy. Trim what you **send**, keep what you **have**.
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
