---
title: Two programs that find each other
stage: The working program
file: cli.py
gives: A server you can add to Claude, and a host to test it with
prod: Plugging your server into Claude Desktop or another MCP client takes just one config entry pointing at this command: `{"mcpServers": {"weather": {"command": "python", "args": ["/full/path/run.py", "serve"]}}}`.
deep: mcp
---
An MCP server is meant to be launched behind the scenes by a host application like Claude Desktop, reading JSON-RPC lines on standard input and writing replies to standard output. That makes testing awkward unless you also have a small host of your own to talk to it from the terminal.

So this command-line tool wears two hats. Run `serve` and it acts as the quiet MCP server an assistant app launches; run `approve` or `ask` and it plays the host, connecting to the server, checking a saved `approved.json` file before invoking any tool, and passing `key=value` arguments cleanly. If a tool has not been approved yet, it refuses with exit code `1` and tells you the exact command to run next.

```build
=== task
`main(argv, connect)` knows `serve`; `approve TOOL`; and `ask TOOL key=value...`. `connect()` returns `(send, receive)`. Approvals live in `approved.json`. Unapproved tools end with code 1 and a sentence that says which command to type. `arguments(pairs)` turns `["city=Oslo"]` into a dict, and raises `ValueError` for a part without `=`.
=== starter
import json, os, sys
from hosting import Host
from stateless import make_both
from transport import serve
from weather import TOOLS

USAGE = """python run.py serve                     be a server (an app starts this)
python run.py approve TOOL              allow a tool, as it is today
python run.py ask TOOL key=value...     call it"""

def arguments(pairs: list[str]) -> dict[str, str]:
    out = {}
    for part in pairs:
        if "=" not in part:
            raise ValueError(f"Write arguments as key=value, not {part}")
        key, value = part.split("=")
        out[key] = value
    return out

def load() -> dict:
    if not os.path.exists("approved.json"):
        return {}
    with open("approved.json", encoding="utf-8") as f:
        return json.load(f)

def save(approved: dict) -> None:
    with open("approved.json", "w", encoding="utf-8") as f:
        json.dump(approved, f, indent=1)

def main(argv: list[str], connect=None) -> int:
    if argv == ["serve"]:
        serve(make_both("weather", TOOLS), sys.stdin, lambda s: (sys.__stdout__.write(s), sys.__stdout__.flush()), sys.stderr.write)
        return 0
    if len(argv) < 2 or argv[0] not in ("approve", "ask"):
        print(USAGE)
        return 2
    try:
        host = Host(*connect(), load())
        host.start()
        if argv[0] == "approve":
            host.approve(argv[1])
            pass
            print(f"{argv[1]} is allowed: {host.tools[argv[1]]['description']}")
        else:
            print(host.call(argv[1], arguments(argv[2:])))
    except PermissionError as e:
        print(f"{e}. To allow it: python run.py approve {argv[1]}")
        return 1
    except (ValueError, KeyError, RuntimeError, ConnectionError) as e:
        print(f"Error: {e}")
        return 1
    return 0
=== lines
part.split("=") :: `query=a=b` breaks into three. Cut only at the first sign.
pass :: The yes is forgotten when the program ends.
=== check
Reads arguments :: arguments(["city=Oslo", "q=a=b"]) == {"city": "Oslo", "q": "a=b"}
First approve, then ask :: _flow() == [1, 0, 0]
Tells you what to do :: "approve get_weather" in _say(["ask", "get_weather", "city=Oslo"])
Usage and mistakes :: [_code([]), _code(["ask", "get_weather", "Oslo"])] == [2, 1]
=== helpers
import contextlib, io, tempfile
from server import make_server
def _connect():
    handle, box = make_server("w", TOOLS), []
    def send(l):
        if r := handle(l): box.append(r)
    return send, lambda: box.pop(0) if box else ""
def _run(calls):
    here, out = os.getcwd(), []
    with tempfile.TemporaryDirectory() as d:
        os.chdir(d)
        try:
            for a in calls:
                b = io.StringIO()
                with contextlib.redirect_stdout(b): c = main(a, _connect)
                out.append((c, b.getvalue()))
        finally: os.chdir(here)
    return out
def _flow(): return [c for c, _ in _run([["ask", "get_weather", "city=Oslo"], ["approve", "get_weather"], ["ask", "get_weather", "city=Oslo"]])]
def _say(a): return _run([a])[0][1]
def _code(a): return _run([a])[0][0]
=== hint
`serve(make_both("weather", TOOLS), sys.stdin, write, sys.stderr.write)`, where `write` also flushes.
=== solution
import json, os, sys
from hosting import Host
from stateless import make_both
from transport import serve
from weather import TOOLS

USAGE = """python run.py serve                     be a server (an app starts this)
python run.py approve TOOL              allow a tool, as it is today
python run.py ask TOOL key=value...     call it"""

def arguments(pairs: list[str]) -> dict[str, str]:
    out = {}
    for part in pairs:
        if "=" not in part:
            raise ValueError(f"Write arguments as key=value, not {part}")
        key, value = part.split("=", 1)
        out[key] = value
    return out

def load() -> dict:
    if not os.path.exists("approved.json"):
        return {}
    with open("approved.json", encoding="utf-8") as f:
        return json.load(f)

def save(approved: dict) -> None:
    with open("approved.json", "w", encoding="utf-8") as f:
        json.dump(approved, f, indent=1)

def main(argv: list[str], connect=None) -> int:
    if argv == ["serve"]:
        serve(make_both("weather", TOOLS), sys.stdin, lambda s: (sys.__stdout__.write(s), sys.__stdout__.flush()), sys.stderr.write)
        return 0
    if len(argv) < 2 or argv[0] not in ("approve", "ask"):
        print(USAGE)
        return 2
    try:
        host = Host(*connect(), load())
        host.start()
        if argv[0] == "approve":
            host.approve(argv[1])
            save(host.approved)
            print(f"{argv[1]} is allowed: {host.tools[argv[1]]['description']}")
        else:
            print(host.call(argv[1], arguments(argv[2:])))
    except PermissionError as e:
        print(f"{e}. To allow it: python run.py approve {argv[1]}")
        return 1
    except (ValueError, KeyError, RuntimeError, ConnectionError) as e:
        print(f"Error: {e}")
        return 1
    return 0
```
