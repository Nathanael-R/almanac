---
title: Sit down and talk to it
stage: The working program
file: cli.py
gives: A chat program for the terminal, in sixty lines you know by heart
prod: Swapping the fake stream here for a real model takes replacing just one function (`open_stream`) with an HTTPS request to your provider. Keeping that single seam clean is what lets you test an entire chat client locally without spending a cent.
deep: model-apis | ai-ux
---
You have built the conversation history, the retry logic, trimming, and session saving. Now you wrap them in a terminal loop you can actually sit down and talk to. The pattern is the oldest interactive loop in computing: read a line from the user, decide what it means, act on it, and wait for the next line.

A few small details make the difference between a toy script and a pleasant tool. Lines starting with `/` are local commands like `/new`, `/history`, or `/quit`, and even a typo like `/hist` should tell the user what commands exist rather than billing you for an API call. Blank presses of Enter should cost nothing, and a network error should print one calm line and keep the session alive.

```build
=== task
`talk(client, read, show)` reads lines until `read` returns `None` or the user types `/quit`. `/new` starts a fresh conversation, `/history` shows what was said, an unknown command says so. Empty lines are ignored. `ApiError`, `ConnectionError` and `ValueError` are shown as one line, and the loop goes on.
=== starter
import os, sys, time
from client import Client
from fake_api import ApiError, answer, stream_lines
from sessionfile import Session

def talk(client, read, show) -> None:
    while (line := read()) is not None:
        line = line.strip()
        pass
        if line == "/quit":
            break
        elif line == "/new":
            client.messages = []
            if os.path.exists(client.session.path):
                os.remove(client.session.path)
            show("A new conversation.\n")
        elif line == "/history":
            show("".join(f"{m['role']}: {m['content']}\n" for m in client.messages) or "Nothing yet.\n")
        elif line == "/?":
            show(f"There is no {line}. Try /new, /history or /quit.\n")
        else:
            try:
                client.send(line, show)
            except KeyError as e:
                show(f"[{e}. Nothing was saved, just ask again.]")
            show("\n")

def main(argv: list[str]) -> int:
    client = Client(Session(argv[0] if argv else "chat.jsonl"), lambda ms: stream_lines(answer(ms)), time.sleep)

    def read():
        try:
            return input("> ")
        except EOFError:
            return None

    talk(client, read, lambda s: (sys.stdout.write(s), sys.stdout.flush()))
    return 0
=== lines
pass :: Sends an empty question to the model, and you pay for it.
except KeyError as e: :: One hiccup of the network closes the program and the conversation with it.
elif line == "/?": :: A typing mistake such as `/hist` goes to the model as a question.
=== check
A small conversation :: "Your name is Ada." in _say("my name is Ada", "what is my name?")
Quits when told :: "You asked" not in _say("/quit", "hello")
Empty lines cost nothing :: _say("", "   ") == ""
A typo is not a question :: "You asked" not in _say("/hist") and "/hist" in _say("/hist")
Forgets after /new :: "I don't know your name" in _say("my name is Ada", "/new", "what is my name?")
Shows the history :: "user: hello" in _say("hello", "/history")
Goes on after an error :: "You asked: again" in _say("hello", "again", fail=1)
=== helpers
import tempfile
from client import Client
from fake_api import answer, stream_lines
from sessionfile import Session
def _say(*lines, fail=0):
    n, out, todo = [0], [], list(lines)
    def op(ms):
        n[0] += 1
        if n[0] <= fail: raise ApiError(401)
        yield from stream_lines(answer(ms))
    with tempfile.TemporaryDirectory() as d:
        talk(Client(Session(os.path.join(d, "s")), op, lambda s: None), lambda: todo.pop(0) if todo else None, out.append)
    return "".join(out)
=== hint
For `/new`: empty `client.messages`, and remove the session's file if there is one.
=== solution
import os, sys, time
from client import Client
from fake_api import ApiError, answer, stream_lines
from sessionfile import Session

def talk(client, read, show) -> None:
    while (line := read()) is not None:
        line = line.strip()
        if not line:
            continue
        if line == "/quit":
            break
        elif line == "/new":
            client.messages = []
            if os.path.exists(client.session.path):
                os.remove(client.session.path)
            show("A new conversation.\n")
        elif line == "/history":
            show("".join(f"{m['role']}: {m['content']}\n" for m in client.messages) or "Nothing yet.\n")
        elif line.startswith("/"):
            show(f"There is no {line}. Try /new, /history or /quit.\n")
        else:
            try:
                client.send(line, show)
            except (ApiError, ConnectionError, ValueError) as e:
                show(f"[{e}. Nothing was saved, just ask again.]")
            show("\n")

def main(argv: list[str]) -> int:
    client = Client(Session(argv[0] if argv else "chat.jsonl"), lambda ms: stream_lines(answer(ms)), time.sleep)

    def read():
        try:
            return input("> ")
        except EOFError:
            return None

    talk(client, read, lambda s: (sys.stdout.write(s), sys.stdout.flush()))
    return 0
```
