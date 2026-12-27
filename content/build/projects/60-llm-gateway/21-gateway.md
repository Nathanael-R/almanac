---
title: Put the layers in order
stage: Run it for real
file: gateway.py
gives: Twenty files become one object, and its settings can change while it runs
prod: The class that puts everything together is often called the **composition root**. When you join a new team, find theirs first, because it shows you how the system fits together. Web frameworks call this kind of stack middleware.
deep: architecture#The same product at three sizes | architecture#Decision records
---
Every part exists. What is missing is the order, and the order **is** the design:

| From outside to inside | Because |
|---|---|
| logs | they must see everything, refusals too |
| replays | a repeat should cost nothing at all |
| front door | who is it, and is the request valid? |
| cache | a hit needs no money |
| spending | nothing goes further without a reservation |
| caller | retries, breaker, fallback |

```predict
Q: You swap cache and spending, so spending is outside. The tests of both files still pass. What goes wrong?
- Nothing, both layers still run >> Both run, and that is the problem.
+ Teams with an empty budget cannot even get cached answers, and hits use up their minute >> Each part is right and the whole is wrong. That is why a system needs tests of its own, not only tests of its files.
```

```build
=== task
Build the gateway. `reload` loads the settings first; if they are bad, `BadSettings` comes out and the old ones keep running. It sets the budgets (dollars → micro-dollars) and the rate, builds the layers in the order above, and swaps `self.door` and `self.open_stream` at the very end. Ledger, breakers, cache of replays and metrics are made **once** and survive a reload. `stream` finds the team, parses the body and opens a stream.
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

`self.inner` looks strange: a function that only calls `self.front`. It is what makes the swap work. The logs and replays hold on to `inner` for ever, and `inner` looks up `self.front` **at each request**. Changing one name switches everything, and no request ever sees half of the old settings and half of the new.

Reloading empties the cache, because `with_cache` is made anew. That is on purpose: after `smart` moved to another model, nobody wants yesterday's answers.
