---
title: Put the layers in order
stage: Run it for real
file: gateway.py
gives: Twenty files become one object, and its settings can change while it runs
prod: The class that puts everything together is often called the **composition root**. When you join a new team, find theirs first, because it shows you how the system fits together. Web frameworks call this kind of stack middleware.
deep: architecture#The same product at three sizes | architecture#Decision records
---
All the parts exist. What is missing is the order, and the order **is** the design. Each layer wraps the ones inside it:

| From outside to inside | Why there |
|---|---|
| logs | they have to see everything, refusals too |
| replays | a repeat should cost nothing at all |
| front door | who is it, and is the request valid? |
| cache | a hit needs no money |
| spending | nothing goes any further without a reservation |
| caller | retries, breaker, other providers |

## The last one added is the outermost

You build from the inside to the outside. That is easy to get wrong when reading the code:

```python
def layer(name, app):
    return lambda: f"{name}({app()})"

app = lambda: "caller"
app = layer("spending", app)
app = layer("cache", app)
print(app())
```

```output
cache(spending(caller))
```

A request comes to the cache first, although that line is at the bottom.

```predict
Q: You swap cache and spending, so that spending is outside. The tests of both files still pass. What goes wrong?
- Nothing, both layers still run >> Both run, and that is the problem.
+ Teams with an empty budget cannot even get cached answers, and hits use up their minute >> Each part is right, and the whole is wrong. That is why a system needs tests of its own, not only tests of its files.
```

## Changing settings while it runs

The gateway should never stop, not even for new settings. So `reload` builds everything new, and at the end changes a single name. The parts outside do not hold the old function itself. They hold a small function that looks it up **on each request**:

```python
class Shop:
    def __init__(self):
        self.front = lambda: "old settings"
        self.fixed = self.front
        self.inner = lambda: self.front()

s = Shop()
s.front = lambda: "new settings"
print(s.fixed(), "|", s.inner())
```

```output
old settings | new settings
```

`fixed` still points to the old function. `inner` follows the change. So no request ever sees half of the old settings and half of the new.

## What has to survive

The ledger, the breakers, the stored replies and the metrics are **state**, not settings. If `reload` created new breakers, the gateway would forget that Alpha is down each time somebody changes a budget.

```build
=== task
1. `__init__` is right already, so read it carefully. In `reload`, load the settings **first**. If they are bad, nothing else may happen.
2. Set the budgets (dollars become micro-dollars) and `per_minute`. Create no new breakers.
3. Build the layers in the right order: caller, spending, cache. Then `self.open_stream`, and at the end `self.front`.
4. `stream`: find the team by its key, parse the body, open the stream.
=== starter
import json
from adapters import ADAPTERS
from buckets import Buckets
from caching import with_cache
from circuit import Breaker
from failover import make_caller
from front import handle
from ledger import Ledger
from logs import with_logs
from messages import parse_request
from metrics import Metrics
from replays import with_replays
from settings import load_settings
from spending import with_spending
from streaming import make_streamer
from world import pieces

class Gateway:
    def __init__(self, settings: str, keys, db, clock, rand, write):
        self.keys, self.clock, self.rand, self.draining = keys, clock, rand, False
        self.metrics = Metrics()
        self.sinks = [self.metrics.record, lambda line: write(json.dumps(line))]
        self.ledger, self.buckets = Ledger(db, clock), Buckets(clock)
        self.breakers = {name: Breaker(clock) for name in ADAPTERS}
        self.inner = lambda headers, raw: self.front(headers, raw)
        self.replaying = with_replays(self.inner, clock)
        self.door = with_logs(self.replaying, clock, self.sinks)
        self.reload(settings)

    def reload(self, text: str) -> None:
        self.breakers = {name: Breaker(self.clock) for name in ADAPTERS}
        s = load_settings(text)
        app = make_caller(s.routes, ADAPTERS, self.breakers, self.clock, self.rand, s.patience)
        app = with_cache(app, self.clock)
        app = with_spending(app, self.ledger, self.buckets, s.routes)
        self.front = lambda headers, raw: handle(app, self.keys, headers, raw)

    def stream(self, headers: dict, raw):
        return self.open_stream(parse_request("search", raw))
=== lines
self.breakers = {name: Breaker(self.clock) for name in ADAPTERS} :: The first one, in `__init__`, is right. The one in `reload` forgets that Alpha is down, each time somebody changes a budget. State lives longer than settings.
app = with_cache(app, self.clock) :: This wraps the caller first, so spending ends up outside. The layer added **last** is the outermost.
parse_request("search", raw) :: Everyone is the search team, and nobody needs a key. The second door of a house is the one people forget to lock.
=== check
A request goes all the way through :: _ask(_g())[0] == 200
The budget is really set :: _ask(_g(budgets={"search": 0}))[2]["error"]["code"] == "budget_used_up"
The rate is really set :: _ask(_g(per_minute=50))[2]["error"]["code"] == "too_long"
Cached answers need no money :: _cached() == [200, 200, True]
Repeats are logged but not run :: _repeat() == (1, 2)
Bad settings change nothing :: _bad() == ("BadSettings", 200)
A reload keeps the memory of an outage :: _memory() == "open"
A reload keeps what was spent :: _spent()
Refused requests are logged too :: _refused() == 401
Streams need a key as well :: _stream(None) == "bad_key" and "[DONE]" in _stream("ok")
=== helpers
import world
from errors import GatewayError
from keys import KeyStore
_BASE = {"routes": {"smart": ["alpha-large", "beta-large"]}, "budgets": {"search": 10}, "per_minute": 60_000}
def _g(**kw):
    world.calm(); ks = KeyStore(); g = Gateway(json.dumps({**_BASE, **kw}), ks, world.open_db(), world.clock, lambda: 0.5, lambda s: g_lines.append(s)); g.key = ks.issue("search"); g_lines.clear(); return g
g_lines = []
def _raw(**kw): return {"model": "smart", "messages": [{"role": "user", "content": "hi"}], "max_tokens": 100, **kw}
def _ask(g, **kw): return g.door({"authorization": f"Bearer {g.key}", **kw.pop("head", {})}, _raw(**kw))
def _cached():
    g = _g(); a = _ask(g, cache=True); g.reload.__self__.ledger.set_cap("search", 0); b = _ask(g, cache=True); return [a[0], b[0], b[2].get("cached")]
def _repeat():
    g = _g(); [_ask(g, head={"idempotency-key": "1"}) for _ in range(2)]; return len(world.CALLS), len(g_lines)
def _bad():
    g = _g()
    try: g.reload(json.dumps({**_BASE, "routes": {"smart": ["alpha-larg"]}, "budgets": {"search": 0}}))
    except Exception as e: return type(e).__name__, _ask(g)[0]
def _memory():
    g = _g(); [g.breakers["alpha"].record(False) for _ in range(5)]; g.reload(json.dumps(_BASE)); return g.breakers["alpha"].state()
def _spent():
    g = _g(); _ask(g); left = g.ledger.left("search"); g.reload(json.dumps(_BASE)); return g.ledger.left("search") == left < 10_000_000
def _refused():
    g = _g(); g.door({}, _raw()); return json.loads(g_lines[0])["status"]
def _stream(k):
    g = _g()
    try: return "".join(g.stream({"authorization": f"Bearer {g.key}"} if k else {}, _raw()))
    except GatewayError as e: return e.code
=== hint
Budgets: `self.ledger.set_cap(team, round(dollars * 1_000_000))`. The rate: `self.buckets.per_minute = s.per_minute`. In `stream`: first `self.keys.authenticate(headers.get("authorization"))`.
=== solution
import json
from adapters import ADAPTERS
from buckets import Buckets
from caching import with_cache
from circuit import Breaker
from failover import make_caller
from front import handle
from ledger import Ledger
from logs import with_logs
from messages import parse_request
from metrics import Metrics
from replays import with_replays
from settings import load_settings
from spending import with_spending
from streaming import make_streamer
from world import pieces

class Gateway:
    def __init__(self, settings: str, keys, db, clock, rand, write):
        self.keys, self.clock, self.rand, self.draining = keys, clock, rand, False
        self.metrics = Metrics()
        self.sinks = [self.metrics.record, lambda line: write(json.dumps(line))]
        self.ledger, self.buckets = Ledger(db, clock), Buckets(clock)
        self.breakers = {name: Breaker(clock) for name in ADAPTERS}
        self.inner = lambda headers, raw: self.front(headers, raw)
        self.replaying = with_replays(self.inner, clock)
        self.door = with_logs(self.replaying, clock, self.sinks)
        self.reload(settings)

    def reload(self, text: str) -> None:
        s = load_settings(text)
        for team, amount in s.budgets.items():
            self.ledger.set_cap(team, round(amount * 1_000_000))
        self.buckets.per_minute = s.per_minute
        app = make_caller(s.routes, ADAPTERS, self.breakers, self.clock, self.rand, s.patience)
        app = with_spending(app, self.ledger, self.buckets, s.routes)
        app = with_cache(app, self.clock)
        self.open_stream = make_streamer(pieces, s.routes, self.breakers, self.ledger, self.buckets)
        self.front = lambda headers, raw: handle(app, self.keys, headers, raw)

    def stream(self, headers: dict, raw):
        team = self.keys.authenticate(headers.get("authorization"))
        return self.open_stream(parse_request(team, raw))
```

## What you have now

A complete gateway in one object, whose settings can be changed while it runs. The class that puts everything together is often called the **composition root**. If you join a new team, look for theirs first, since it shows how the whole system fits together.

Reloading empties the cache, because `with_cache` is created again. That is on purpose: if `smart` now means another model, nobody wants the old answers.

What is missing is a connection to the outside.
