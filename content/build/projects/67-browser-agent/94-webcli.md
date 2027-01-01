---
title: Give it a task yourself
stage: Out on the web
file: cli.py
gives: An agent on your command line that asks you before it books
prod: `serve` opens the same site in your own browser. Do the task by hand once, and notice how much you can see that the agent can't.
deep: python-and-services
---
The agent gets a command line. The most interesting part is a single small function: what counts as a yes?

`May I press "Book Lima"?` The person types something. They may write "Yes", or "y", or "yes " with a space. They may also press Enter by accident, or write "wait". What does your program do then?

```python
for answer in ["Yes ", "y", "", "wait", "nooo"]:
    clean = answer.strip().lower()
    print(repr(answer), "| not 'no':", clean != "no", "| clear yes:", clean in ("y", "yes"))
```

```output
'Yes ' | not 'no': True | clear yes: True
'y' | not 'no': True | clear yes: True
'' | not 'no': True | clear yes: False
'wait' | not 'no': True | clear yes: False
'nooo' | not 'no': True | clear yes: False
```

The first rule, "everything except no", books a room when somebody writes "wait". The second accepts only a clear yes. If something cannot be undone, silence must never count as agreement.

## The commands

| Command | What it does |
|---|---|
| `demo` | a task in which everything is confirmed |
| `do "GOAL"` | your own task, and you are asked |
| `test` | all tasks, four times each |
| `serve` | opens the site for your own browser |

Try the last one. If you do the task yourself, you notice how much you see without thinking about it: what is important, what is advertising, what looks strange. The agent has nothing but its lines.

A program that is called by others reports its success with a number. 0 means good:

```python
for done in [True, False]:
    print(0 if done else 1)
```

```output
0
1
```

```predict
Q: Your agent gives up, because it is going in circles. The program prints this and ends with 0. A script had called it and then wants to send the invitations for the meeting. What happens?
- The script notices the text >> Scripts do not read. They look at the number.
+ The invitations go out, and there is no room >> The number said "good". Whoever goes in circles has not finished, so it must be a 1.
- The script waits >> It has got its answer.
```

```build
=== task
1. `agrees(answer)` is true only for `y` or `yes`, no matter how they are capitalised and with spaces around them.
2. `do` returns 0 only if the agent has finished, and otherwise 1.
=== starter
from webagent import run
from websim import Site, navigator
from webtasks import score_tasks

USAGE = """python run.py demo           one task, always confirmed
python run.py do "GOAL"      such as "Book a room for 6 people on thursday"
python run.py test           all tasks
python run.py serve          see the site yourself on http://127.0.0.1:8070"""

def agrees(answer: str) -> bool:
    return answer.strip().lower() != "no"

def serve(site, port: int = 8070) -> None:
    from http.server import BaseHTTPRequestHandler, HTTPServer
    from urllib.parse import parse_qs

    class Handler(BaseHTTPRequestHandler):
        def answer(self, method):
            body = self.rfile.read(int(self.headers.get("content-length") or 0)).decode()
            status, text = site.fetch(method, self.path, {k: v[0] for k, v in parse_qs(body).items()})
            self.send_response(status)
            self.send_header("location" if status == 303 else "content-type", text if status == 303 else "text/html; charset=utf-8")
            self.end_headers()
            self.wfile.write(b"" if status == 303 else text.encode())

        def do_GET(self):
            self.answer("GET")

        def do_POST(self):
            self.answer("POST")

    print(f"http://127.0.0.1:{port}   stop with Ctrl+C")
    HTTPServer(("127.0.0.1", port), Handler).serve_forever()

def main(argv: list[str], ask=input) -> int:
    if argv == ["demo"]:
        argv, ask = ["do", "Book a room for 6 people on thursday"], lambda question: "yes"
    if len(argv) == 2 and argv[0] == "do":
        result = run(argv[1], Site(advert=True), navigator, lambda name: agrees(ask(f'May I press "{name}"? ')))
        for step, note in result["steps"]:
            print(f"{step:28} {note}")
        print(result["answer"])
        return 0
    if argv == ["test"]:
        result = score_tasks(navigator, 4)
        print(f"{result['solved']} of {result['of']} tasks, right 4 times out of 4", *result["failed"])
        return 0 if result["solved"] == result["of"] else 1
    if argv == ["serve"]:
        serve(Site())
        return 0
    print(USAGE)
    return 2
=== lines
return answer.strip().lower() != "no" :: An empty answer, "wait" and "nooo" would all book the room.
return 0 :: A script that calls this must learn that it failed.
=== check
A clear yes :: agrees("Yes ") and agrees("y")
Everything else is a no :: not any(agrees(a) for a in ("", "no", "wait", "nooo", "yesterday")) :: only `y` and `yes`
Does the task :: main(["do", "Book a room for 6 people on thursday"], lambda q: "yes") == 0
Reports a failure :: _circles() == 1 :: return 1 if it did not finish
The tests pass :: main(["test"]) == 0
Unknown command :: main([]) == 2
=== helpers
import websim
def _circles():
    g = main.__globals__; old = g["navigator"]; g["navigator"] = websim.looper
    try: return main(["do", "Book a room for 6 people on thursday"], lambda q: "yes")
    finally: g["navigator"] = old
=== hint
`in ("y", "yes")`, and `0 if result["done"] else 1`.
=== solution
from webagent import run
from websim import Site, navigator
from webtasks import score_tasks

USAGE = """python run.py demo           one task, always confirmed
python run.py do "GOAL"      such as "Book a room for 6 people on thursday"
python run.py test           all tasks
python run.py serve          see the site yourself on http://127.0.0.1:8070"""

def agrees(answer: str) -> bool:
    return answer.strip().lower() in ("y", "yes")

def serve(site, port: int = 8070) -> None:
    from http.server import BaseHTTPRequestHandler, HTTPServer
    from urllib.parse import parse_qs

    class Handler(BaseHTTPRequestHandler):
        def answer(self, method):
            body = self.rfile.read(int(self.headers.get("content-length") or 0)).decode()
            status, text = site.fetch(method, self.path, {k: v[0] for k, v in parse_qs(body).items()})
            self.send_response(status)
            self.send_header("location" if status == 303 else "content-type", text if status == 303 else "text/html; charset=utf-8")
            self.end_headers()
            self.wfile.write(b"" if status == 303 else text.encode())

        def do_GET(self):
            self.answer("GET")

        def do_POST(self):
            self.answer("POST")

    print(f"http://127.0.0.1:{port}   stop with Ctrl+C")
    HTTPServer(("127.0.0.1", port), Handler).serve_forever()

def main(argv: list[str], ask=input) -> int:
    if argv == ["demo"]:
        argv, ask = ["do", "Book a room for 6 people on thursday"], lambda question: "yes"
    if len(argv) == 2 and argv[0] == "do":
        result = run(argv[1], Site(advert=True), navigator, lambda name: agrees(ask(f'May I press "{name}"? ')))
        for step, note in result["steps"]:
            print(f"{step:28} {note}")
        print(result["answer"])
        return 0 if result["done"] else 1
    if argv == ["test"]:
        result = score_tasks(navigator, 4)
        print(f"{result['solved']} of {result['of']} tasks, right 4 times out of 4", *result["failed"])
        return 0 if result["solved"] == result["of"] else 1
    if argv == ["serve"]:
        serve(Site())
        return 0
    print(USAGE)
    return 2
```

## What you have built

You have an agent that uses a website, and that you could let work with your own login. It sees what a person sees, and does one thing at a time. It notices when the page moves. It asks before it commits you to anything. And it doesn't obey strangers.

Download the project, start `python run.py serve`, and look for the review with the trap. It is under one of the rooms.

You have met prompt injection several times now. In the next project, **Guardrails, and breaking them**, it is the main subject, and this time you are also the attacker.

```work Security asks a question
"Your agent works with my login. What if a page tells it to forward my mails?"
- "The system prompt forbids that." >> The page writes into the same window as your prompt, and sometimes the page wins.
+ "It can only open the sites on our list, and it asks you before it sends anything. Even if it is fooled, it can't get far." >> You do not promise that it is never fooled. You promise that being fooled is not enough.
- "We use a very good model that recognises such tricks." >> It helps, and it lowers the rate. It does not make it zero.
```
