---
title: Build the chat window for the terminal
stage: The working program
file: cli.py
gives: A chat program for the terminal that you understand completely
prod: To use a real model here, you replace one function, `open_stream`, with a request to your provider. Because everything else stays the same, you can test the whole chat client on your laptop for free.
deep: model-apis | ai-ux
---
The client can send a message. Now a person should be able to use it. The program reads a line, decides what it means, does it, and waits for the next one. Programs of this kind have worked that way for decades.

## Not every line is a question

| The user types | What should happen |
|---|---|
| nothing, or only spaces | nothing, an empty request would cost money |
| `/quit` | the program ends |
| `/new` | a new conversation begins |
| `/history` | shows what was said |
| `/hist` or another unknown command | a hint, not a call to the model |
| anything else | goes to the model |

The order of the checks matters: special cases first, the normal case last. `continue` jumps to the next round of the loop, and `break` leaves it:

```python
for line in ["", "hello", "/stop", "never reached"]:
    if not line:
        continue
    if line.startswith("/"):
        break
    print("to the model:", line)
```

```output
to the model: hello
```

An empty string counts as false in Python, so `not line` is true for it.

## One error must not end the conversation

The network fails for a moment, `send` raises an error, and without protection the whole program closes. Catch the errors that belong to a normal day, show one calm line, and go on. Since nothing was saved, the user can simply ask again.

## Easy to test

`talk` does not call `input` and `print` itself. It receives `read` and `show` as parameters. The real program passes the keyboard and the screen. A test passes a prepared list of lines and collects the output:

```python
lines = iter(["hello", None])

def read():
    return next(lines)

while (line := read()) is not None:
    print("got", line)
```

```output
got hello
```

`None` means that no more input will come.

```predict
Q: A user mistypes `/histroy`. Without a rule for unknown commands, what happens?
- The program reports an error >> It has no reason to. The line looks like any other text.
+ The text goes to the model as a question >> You pay for it, the user gets a confusing answer, and it even stays in the history.
- Nothing happens >> Every line that is not caught by a rule ends up in the last branch.
```

```build
=== task
Three details are wrong in `talk`:

1. Skip empty lines.
2. Treat **every** line that begins with `/` and is not a known command as a typing mistake.
3. Catch the errors that `send` can raise: `ApiError`, `ConnectionError` and `ValueError`.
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

## What you have built

A chat client that remembers, streams, retries, shortens and saves, and you know the reason for every line. To use a real model, you replace one function, `open_stream`, with a request to a provider. All the rest stays the same, so you can keep testing on your laptop for free.

So far the model has produced text for people to read. In the next project, **Invoice reader**, it produces data that another program works with, and then "almost right" is no longer enough.
