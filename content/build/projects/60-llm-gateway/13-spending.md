---
title: Admit it, then let it run
stage: Nobody spends it all
file: spending.py
gives: No request reaches a provider without a place in the queue and money behind it
prod: Decide on purpose what happens if the ledger's database is down. **Fail closed**: nobody gets answers. **Fail open**: everybody does, without limits. Many teams choose fail open with a small emergency limit for each server. What matters is that somebody chose.
deep: cost-and-latency#Budgets that act | architecture#Guardrails
---
Here you write your first **layer**. It takes the `app` from the last stage and returns a new one that asks two questions first: is there room in the bucket, and is there money?

The hard part is the end. Whatever happens in between, the reservation must be closed: after an answer, after an error, after a crash in code that somebody writes next year.

```build
=== task
`admit` takes coins for `size + max_tokens`, then reserves the worst case of all candidates. Refusals: 429 `slow_down` with `retry_after`; 400 `too_long` if it can never fit in the bucket; 402 `budget_used_up`, giving the coins back. It returns `finish(spent, used)`, which settles the money and gives back unused coins. `with_spending` wraps an app: admit, call, finish with the real numbers. If the app fails, finish with 0 and 0.
=== starter
import math
from errors import GatewayError
from messages import size
from prices import cost, worst_case
from routing import candidates

def admit(req, ledger, buckets, routes):
    coins = size(req) + req.max_tokens
    if buckets.take(req.team, coins):
        raise GatewayError(429, "slow_down", "too many tokens this minute")
    ticket = ledger.reserve(req.team, worst_case(req, routes[req.model][0]))
    if ticket is None:
        raise GatewayError(402, "budget_used_up", "this team's budget is used up")
    def finish(spent: int, used: int) -> None:
        ledger.settle(ticket, spent)
    return finish

def with_spending(app, ledger, buckets, routes):
    def layer(req):
        finish = admit(req, ledger, buckets, routes)
        reply = app(req)
        finish(cost(reply.model, reply.input, reply.output), reply.input + reply.output)
        return reply
    return layer
=== lines
"too many tokens this minute") :: The bucket has just told you how long to wait. Pass it on as `retry_after`, or every client invents its own waiting time.
routes[req.model][0] :: Looks at the first choice only. If the second model is dearer, the reservation is too small. It also crashes for an exact model name. Ask `candidates`.
raise GatewayError(402 :: The coins were taken a moment ago and are never returned. A team without money then also runs out of coins.
reply = app(req) :: If this raises, `finish` never runs and the money stays held. Use `try` and `finally`.
=== check
The real cost is booked :: _spent() == cost("alpha-large", 10, 20)
Nothing stays held after an error :: _after_error() == (10_000_000, 0)
Even after a crash nobody planned :: _after_error(ValueError("bug")) == (10_000_000, 0)
Too fast, with a waiting time :: (lambda e: (e.status, e.code, e.retry_after > 0))(_err(per_minute=1000, times=2)) == (429, "slow_down", True)
Too large for ever is a 400 :: _err(per_minute=100).code == "too_long"
No money :: (lambda e: (e.status, e.code))(_err(cap=5)) == (402, "budget_used_up")
No money gives the coins back :: _coins()
The dearest candidate counts :: _worst()
Unused coins return :: _unused() == 0
=== helpers
from messages import Reply, Request
from ledger import Ledger
from buckets import Buckets
from world import Clock, open_db
_R = {"smart": ["alpha-large", "beta-large"], "odd": ["alpha-small", "alpha-large"]}
_Q = Request("a", "smart", ({"role": "user", "content": "hi"},), max_tokens=900)
def _kit(cap=10_000_000, per_minute=100_000):
    c = Clock(0.0); l = Ledger(open_db(), c); l.set_cap("a", cap); return l, Buckets(c, per_minute)
def _app(req): return Reply("x", "alpha-large", "alpha", 10, 20)
def _spent():
    l, b = _kit(); with_spending(_app, l, b, _R)(_Q); return 10_000_000 - l.left("a")
def _after_error(e=GatewayError(502, "provider_error", "x")):
    l, b = _kit(per_minute=1000)
    def app(req): raise e
    try: with_spending(app, l, b, _R)(_Q)
    except Exception: pass
    return l.left("a"), b.take("a", 1000)
def _err(times=1, **kw):
    l, b = _kit(**kw); app = with_spending(lambda r: Reply("x", "alpha-large", "alpha", 100, 900), l, b, _R)
    try:
        for _ in range(times): app(_Q)
    except GatewayError as e: return e
def _coins():
    l, b = _kit(cap=5, per_minute=1000)
    try: with_spending(_app, l, b, _R)(_Q)
    except GatewayError: pass
    return b.take("a", 1000) == 0
def _worst():
    l, b = _kit(cap=10_000); q = Request("a", "odd", ({"role": "user", "content": "hi"},), max_tokens=900)
    try: with_spending(_app, l, b, _R)(q)
    except GatewayError as e: return e.code == "budget_used_up"
def _unused():
    l, b = _kit(per_minute=1000); app = with_spending(_app, l, b, _R); app(_Q); return b.take("a", 960)
=== hint
In the layer: `spent = used = 0`, then `try:` call and set both, `return reply`, and `finally: finish(spent, used)`. In `finish`: `buckets.give_back(req.team, coins - used)`, but never a negative number.
=== solution
import math
from errors import GatewayError
from messages import size
from prices import cost, worst_case
from routing import candidates

def admit(req, ledger, buckets, routes):
    worst = max(worst_case(req, name) for name in candidates(req, routes))
    coins = size(req) + req.max_tokens
    wait = buckets.take(req.team, coins)
    if wait == math.inf:
        raise GatewayError(400, "too_long", f"{coins} tokens can never fit in this team's minute")
    if wait:
        raise GatewayError(429, "slow_down", "too many tokens this minute", wait)
    ticket = ledger.reserve(req.team, worst)
    if ticket is None:
        buckets.give_back(req.team, coins)
        raise GatewayError(402, "budget_used_up", "this team's budget is used up")
    def finish(spent: int, used: int) -> None:
        ledger.settle(ticket, spent)
        buckets.give_back(req.team, max(0, coins - used))
    return finish

def with_spending(app, ledger, buckets, routes):
    def layer(req):
        finish = admit(req, ledger, buckets, routes)
        spent = used = 0
        try:
            reply = app(req)
            spent, used = cost(reply.model, reply.input, reply.output), reply.input + reply.output
            return reply
        finally:
            finish(spent, used)
    return layer
```

`admit` is a function of its own because streaming will need it too, two steps after the cache. There the end of the request is somewhere else entirely.

```work Dev, search team
"Our key stopped working at 3 pm. 402. Is the provider down?"
- "Probably, let me look at their status page." >> A 402 comes from us, not from them.
+ "That's our budget. Your team used this month's hundred dollars by 3 pm. Did something change today?" >> A surprise at the end of the month became a question on the same day. Often it is a loop somebody deployed at noon.
- "I'll raise the limit." >> Perhaps. First find out what is spending it.
```
