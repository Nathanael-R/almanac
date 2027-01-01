---
title: One program, two roles: server and host
stage: The working program
file: cli.py
gives: A server you can add to Claude, and a host to test it with
prod: To use your server in Claude Desktop or another MCP client, add one entry to its config: `{"mcpServers": {"weather": {"command": "python", "args": ["/full/path/run.py", "serve"]}}}`.
deep: mcp
---
An MCP server is a strange program. Nobody starts it by hand, and if you do, it sits there silently and waits for JSON. To try it out, you need a host. So your program gets both roles:

| Command | Role |
|---|---|
| `serve` | is the server. An app starts this |
| `approve get_weather` | is a host: shows the tool, and remembers your approval |
| `ask get_weather city=Oslo` | is a host: calls the tool |

`approve` and `ask` start a server of their own in the background, by calling the same program with `serve`.

## An approval must last

`approve` runs, and then the program ends. The next command is a new program and knows nothing of it. So the approvals have to be in a file, `approved.json`. If you forget to save them, `approve` says "allowed", and the next `ask` refuses. That kind of mistake is confusing, because every part looks right on its own.

## Arguments as text

From the command line you get texts such as `city=Oslo`. Cut them at the equals sign, but only at the **first** one. The value may contain one as well:

```python
for part in ["city=Oslo", "query=a=b"]:
    print(part.split("="), part.split("=", 1))
```

```output
['city', 'Oslo'] ['city', 'Oslo']
['query', 'a', 'b'] ['query', 'a=b']
```

The second argument of `split` says how many cuts are allowed at most.

## An error that shows the way

If a tool is not approved, "Permission denied" would be correct, and useless. Better to say what to type next:

```python
tool = "get_weather"
print(f"{tool} is not approved. To allow it: python run.py approve {tool}")
```

```output
get_weather is not approved. To allow it: python run.py approve get_weather
```

```predict
Q: You add your server to an app, and it reports "invalid JSON" at the start. What do you check first?
- The version of the protocol >> That would give a clear error message, not broken JSON.
+ Whether something writes to standard output that is not a message >> A forgotten `print`, a banner of a library, or a warning. Everything except messages belongs in the log.
- The network >> There is none. The app talks to your program directly.
```

```build
=== task
Two details are wrong:

1. In `arguments`, cut only at the first `=`.
2. After `host.approve(...)`, save the approvals with `save(host.approved)`.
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

## What you have built

An MCP server, and the host that uses it. To add it to Claude Desktop, put one entry into its settings:

`{"mcpServers": {"weather": {"command": "python", "args": ["/full/path/run.py", "serve"]}}}`

The weather tool is harmless. In the next project, **Ask your data in plain words**, a model gets something far more powerful: a database. So the question of what it may do becomes much more serious.
