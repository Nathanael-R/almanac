---
title: Sit down and talk to it
stage: The working program
file: cli.py
gives: A chat program for the terminal, in sixty lines you know by heart
prod: To talk to a real model, replace `open_stream` with one HTTPS request to your provider. Nothing else changes. That one seam is what makes a client testable.
deep: model-apis | ai-ux
---
The last file is the conversation loop: read a line, act, repeat. Lines that start with `/` are commands. An error of the network ends the answer, never the program.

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
