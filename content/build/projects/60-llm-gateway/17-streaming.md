---
title: Change your mind before the first word
stage: Fast and cheap
file: streaming.py
gives: Streams get the same protection as normal requests
prod: Measure **time to first token** ([[ttft]]) separately from the total time, because that's the wait people notice. Streams stay open for a minute or more, so check the timeouts on whatever sits in front of you. Load balancers often close "idle" connections after 60 seconds.
deep: cost-and-latency#Where the seconds go | reliability#Circuit breakers and fallbacks
---
With a normal reply you can try another provider at any moment, because the caller has seen nothing. With a stream there is a **point of no return**: the first word. Half an answer from Alpha followed by half an answer from Beta is no answer.

So wait for the first piece *before* you decide. If it does not come, go to the next model. When it is there, stay.

```build
=== task
`make_streamer` returns `open_stream(req)`. It calls `admit`, then goes through the candidates: skip open breakers, start `source(name, req)` and take the first piece. A `ProviderFault` at that point is recorded and the next model is tried, unless it is the caller's fault: then raise it. Return the generator from `frames`, with the first piece back in front. If nobody can start, call `finish(0, 0)` and raise the last error (503 `all_down` if none was tried).
=== starter
from itertools import chain
from errors import GatewayError, can_retry, from_provider
from metering import frames
from routing import candidates
from spending import admit
from world import MODELS, ProviderFault

def make_streamer(source, routes, breakers, ledger, buckets):
    def open_stream(req):
        finish = admit(req, ledger, buckets, routes)
        for name in candidates(req, routes):
            breaker = breakers[MODELS[name]["provider"]]
            if not breaker.allow():
                continue
            pieces = source(name, req)
            breaker.record(True)
            return frames(req, name, pieces, finish)
        raise GatewayError(503, "all_down", "no provider is available right now", 10)
    return open_stream
=== lines
pieces = source(name, req) :: This starts nothing! A generator runs only when somebody asks for its first piece. So the breaker is told "healthy" before the provider was even called. Use `next(pieces)`, and `chain([first], pieces)` to put it back.
raise GatewayError(503 :: The money is still reserved. Every way out of this function has to end in `finish`, either here or inside `frames`.
=== check
A stream starts :: "alpha-large" in _open()[0]
Down before the first word: the next model :: "beta-large" in _open(alpha=529)[0]
The breaker hears about it :: _state(529) == ("open", "closed")
Broken in the middle: it does not switch :: "stream_broken" in _open(alpha="cut")[-1] and "beta" not in "".join(_open(alpha="cut"))
Nobody can start: nothing stays held :: _none() == ("provider_error", 10_000_000)
The caller's fault is not passed around :: _fault() == ("rejected", ["alpha"], 10_000_000)
It is paid for at the end :: _paid() > 0
=== helpers
import world
from circuit import Breaker
from ledger import Ledger
from buckets import Buckets
from messages import Request
_Q = Request("a", "smart", ({"role": "user", "content": "hi"},))
def _kit(**kw):
    world.calm(); world.TROUBLE.update({k: v for k, v in kw.items() if v})
    l = Ledger(world.open_db(), world.clock); l.set_cap("a", 10_000_000)
    b = {n: Breaker(world.clock, 1) for n in ("alpha", "beta")}
    return make_streamer(world.pieces, {"smart": ["alpha-large", "beta-large"]}, b, l, Buckets(world.clock)), l, b
def _open(**kw): return list(_kit(**kw)[0](_Q))
def _state(s): o, _, b = _kit(alpha=s); list(o(_Q)); return b["alpha"].state(), b["beta"].state()
def _err(**kw):
    o, l, _ = _kit(**kw)
    try: list(o(_Q))
    except GatewayError as e: return e.code, l.left("a")
def _none(): return _err(alpha=529, beta=500)
def _fault(): r = _err(alpha=400); return r[0], [c[0] for c in world.CALLS], r[1]
def _paid(): o, l, _ = _kit(); list(o(_Q)); return 10_000_000 - l.left("a")
=== hint
`try: first = next(pieces)`, `except ProviderFault as f: e = from_provider(provider, f)`. If it is not `can_retry(e)` and not `gateway_misconfigured`: `record(True)`, `finish(0, 0)`, `raise e`. Otherwise `record(False)`, `last = e`, `continue`.
=== solution
from itertools import chain
from errors import GatewayError, can_retry, from_provider
from metering import frames
from routing import candidates
from spending import admit
from world import MODELS, ProviderFault

def make_streamer(source, routes, breakers, ledger, buckets):
    def open_stream(req):
        finish = admit(req, ledger, buckets, routes)
        last = GatewayError(503, "all_down", "no provider is available right now", 10)
        for name in candidates(req, routes):
            provider = MODELS[name]["provider"]
            breaker = breakers[provider]
            if not breaker.allow():
                continue
            pieces = source(name, req)
            try:
                first = next(pieces)
            except ProviderFault as f:
                last = from_provider(provider, f)
                mine = can_retry(last) or last.code == "gateway_misconfigured"
                breaker.record(not mine)
                if mine:
                    continue
                break
            breaker.record(True)
            return frames(req, name, chain([first], pieces), finish)
        finish(0, 0)
        raise last
    return open_stream
```

```play Stage 4, running: watch a stream
pick trouble = none:A good day, 529:Alpha is down before it starts, cut:Alpha breaks in the middle, leave:The reader closes the tab :: What happens
look :: In which cases does the reader see text from two models? And what is paid when the reader leaves?
===
import view, world
from buckets import Buckets
from circuit import Breaker
from ledger import Ledger
from messages import Request
from prices import dollars
from streaming import make_streamer
world.calm()
if trouble in ("529", "cut"): world.TROUBLE["alpha"] = 529 if trouble == "529" else "cut"
l = Ledger(world.open_db(), world.clock); l.set_cap("a", 10_000_000)
open_stream = make_streamer(world.pieces, {"smart": ["alpha-large", "beta-large"]}, {n: Breaker(world.clock) for n in ("alpha", "beta")}, l, Buckets(world.clock))
g = open_stream(Request("a", "smart", ({"role": "user", "content": "Explain error E-4012"},)))
held = 10_000_000 - l.left("a"); got = []
for f in g:
    got.append(f.strip())
    if trouble == "leave" and len(got) == 5: g.close(); break
view.tokens([f.removeprefix("data: ") for f in got], "What the reader receives, frame by frame")
view.figures([("Reserved at the start", dollars(held)), ("Paid in the end", dollars(10_000_000 - l.left("a"))), ("Models called", ", ".join(c[1] for c in world.CALLS))])
```
