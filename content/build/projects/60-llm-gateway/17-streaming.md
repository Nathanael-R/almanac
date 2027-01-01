---
title: Failover for streams: decide before the first word
stage: Fast and cheap
file: streaming.py
gives: Streams get the same protection as normal requests
prod: Measure **time to first token** ([[ttft]]) separately from the total time, because that's the wait people notice. Streams stay open for a minute or more, so check the timeouts on whatever sits in front of you. Load balancers often close "idle" connections after 60 seconds.
deep: cost-and-latency#Where the seconds go | reliability#Circuit breakers and fallbacks
---
With a normal answer, you can go to another provider at any time, since the caller has not seen anything yet. With a stream there is a **point of no return**: the first word. Half an answer from Alpha followed by half an answer from Beta is not an answer.

So wait for the first piece **before** you decide. If it does not come, go to the next model. Once it is there, stay with it.

## A generator starts late

There is a trap here. Calling a generator does not start it. It runs only when somebody asks for the first piece:

```python
def source():
    print("(calling the provider)")
    yield "Hello"

pieces = source()
print("I have the generator, but has anything happened?")
print(next(pieces))
```

```output
I have the generator, but has anything happened?
(calling the provider)
Hello
```

If you record "healthy" right after `source(...)`, the provider has not even been called. So ask for the first piece with `next`. If the provider is down, the error comes at exactly this point, and you can still move on.

## Put it back

Now you have taken out the first piece, and it would be missing in the answer. `chain` puts it back in front:

```python
from itertools import chain

pieces = iter(["Hello ", "dear ", "reader"])
first = next(pieces)
print(first, "|", list(chain([first], pieces)))
```

```output
Hello  | ['Hello ', 'dear ', 'reader']
```

## Everybody has to clean up

At the beginning, `admit` reserves money. In the good case, `frames` settles it at the end of the stream. But if no provider can start, `frames` never exists. Then you have to call `finish(0, 0)` here. Every way out of this function has to end with a `finish`, exactly once.

```predict
Q: Alpha breaks off in the middle of a stream, after 50 words. Why not simply continue with Beta?
- Because Beta is slower >> It could be faster, and it would still be wrong.
+ Because Beta would write a different answer >> The two halves would not fit together. It is more honest to say that it has broken off, and let the reader ask again.
- Because the budget is used up >> It is not.
```

```build
=== task
Complete `open_stream(req)`:

1. `admit` the request, and go through the candidates. Skip those whose breaker does not `allow` it.
2. Get the first piece with `next`. After a `ProviderFault`, translate it with `from_provider`. If it can be retried, or is `gateway_misconfigured`: `record(False)`, and go on. If it is the caller's fault: `record(True)`, and stop.
3. With a first piece: `record(True)`, and return `frames(...)`, with the piece back in front.
4. If nobody could start: `finish(0, 0)`, and raise the last error, or 503 `all_down`.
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

## What you have now

The fourth stage: streams have the same protection as normal answers. In the experiment, watch one, and break it.

Measure the time to the first word ([[ttft]]) separately from the whole time, because this is the waiting that people feel.

Your gateway can now do everything that it should. In the last stage it becomes something you can operate.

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
