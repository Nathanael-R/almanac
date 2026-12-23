---
title: Give it a task yourself
stage: Out on the web
file: cli.py
gives: An agent on your command line that asks you before it books
prod: `serve` shows the same site in your own browser. Do the task by hand once. You will notice how much you see that the agent does not.
deep: python-and-services
---
`do "Book a room for 6 people on thursday"` runs the agent and asks you before anything binding. `test` runs the tasks. `serve` opens the site on your own computer, so that you can compare what you see with what the agent sees.

Your answer is typed by a person, so be strict: only a clear "yes" counts. Pressing Enter by accident must not book a room.

```build
=== task
`agrees(answer)` is True only for `y` or `yes`, in any case, with spaces around it. `main(argv, ask)` handles `demo`, `do GOAL`, `test` and `serve`. `do` returns 0 only if the agent finished.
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

```work Security asks a question
"Your agent works with my login. What if a page tells it to forward my mails?"
- "The system prompt forbids that." >> The page writes into the same window as your prompt, and sometimes the page wins.
+ "It can only open the sites on our list, and it asks you before it sends anything. Even if it is fooled, it can't get far." >> You do not promise that it is never fooled. You promise that being fooled is not enough.
- "We use a very good model that recognises such tricks." >> It helps, and it lowers the rate. It does not make it zero.
```
