---
title: The spending layer: admit, run, settle
stage: Nobody spends it all
file: spending.py
gives: No request reaches a provider without a place in the queue and money behind it
prod: Decide what should happen if the ledger's database goes down. If you **fail closed**, nobody gets an answer. If you **fail open**, everyone does and nothing is limited. Many teams fail open with a small emergency limit on each server.
deep: cost-and-latency#Budgets that act | architecture#Guardrails
---
Now you write your first real **layer**. It takes the `app` from the last stage, and returns a new one that asks two questions first: is there room in the bucket, and is there money in the budget?

## What a layer looks like

```python
def with_receipt(app):
    def layer(req):
        print("before")
        try:
            return app(req)
        finally:
            print("after, whatever happened")
    return layer

app = with_receipt(lambda req: req.upper())
print(app("hello"))
```

```output
before
after, whatever happened
HELLO
```

The caller notices nothing. A layer has the same shape as the thing it wraps, so you can put as many as you like around each other.

## The difficult part is the end

Whatever happens in between, the reservation has to be closed: after an answer, after an error, and after a crash in code that somebody will write next year. That is what `finally` is for. Set the values to 0 first, and overwrite them only when there is an answer:

```python
def run(app):
    spent = 0
    try:
        app()
        spent = 25
    finally:
        print("settle", spent)

run(lambda: "fine")
try:
    run(lambda: 1 / 0)
except ZeroDivisionError:
    print("the error still reaches the caller")
```

```output
settle 25
settle 0
the error still reaches the caller
```

## And if the second question says no?

First you take coins from the bucket. Then the budget says no. Now the coins have to go back, or a team without money also uses up its minute. Whenever something consists of several steps, ask yourself: what has to be undone if the next step fails?

```predict
Q: `smart` can mean `alpha-large` or `beta-large`. For which of them do you reserve?
- For the first, since it is usually used >> If it is down and the other one is dearer, too little is reserved.
+ For the dearest of all candidates >> You do not know yet which one will answer. The rest is released anyway.
- For the cheapest >> Then the budget holds only on good days.
```

```build
=== task
`admit` returns a function `finish(spent, used)`:

1. Take `size + max_tokens` coins. If the answer is `math.inf`, raise 400 `too_long`. If you have to wait, raise 429 `slow_down` with this time as `retry_after`.
2. Reserve the worst case of all `candidates`. If there is not enough money, give the coins back, and raise 402 `budget_used_up`.
3. `finish` settles the ticket, and gives back unused coins, but never a negative number.

`with_spending`: admit, call the app, and in `finally` call `finish` with the real cost and tokens, or with 0 and 0 if it failed.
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

## What you have now

No request reaches a provider unless there is room and money for it. `admit` is a function of its own because the streaming in lesson 17 needs it too.

Decide in advance what should happen if the database with the budgets is down. Either nobody gets an answer, or everybody does without a limit. Many teams choose the second, with a small emergency limit on each server.

One way of paying twice is still open.

```work Dev, search team
"Our key stopped working at 3 pm. 402. Is the provider down?"
- "Probably, let me look at their status page." >> A 402 comes from us, not from them.
+ "That's our budget. Your team used this month's hundred dollars by 3 pm. Did something change today?" >> A surprise at the end of the month became a question on the same day. Often it is a loop somebody deployed at noon.
- "I'll raise the limit." >> Perhaps. First find out what is spending it.
```
