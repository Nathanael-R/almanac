---
title: Failover: somebody else answers
stage: Stays up
file: failover.py
gives: A provider goes down, and your users do not notice
prod: Send a little real traffic, say 1%, to your second provider all the time. If you never use your [[fallback]], you'll find out on the worst possible day that the key has expired or the prompt doesn't work on that model.
deep: reliability#Circuit breakers and fallbacks | reliability#Rehearse
---
The parts of this stage are ready, and now they become one function. It goes through the list of candidates, skips those whose breaker is open, tries each of them a little, and moves on when it stays broken. This is called a [[fallback]], or failover. When it works, your users do not notice that a provider is down.

The result is the innermost `app`. All the other layers will be wrapped around it.

## Which errors are a reason to move on?

This decision is the heart of the lesson:

| Error | Move on? | Tell the breaker |
|---|---|---|
| busy, broken, no reply | yes | failure |
| our key does not work there | yes, the other key may be fine | failure |
| the request is wrong | **no**, raise it | healthy: it answered |

If you move on for **every** error, "your text is too long" is sent to every provider in turn.

## One deadline for all of them

If each model got its own 30 seconds, three models would take 90. Calculate the deadline once, before the loop.

## A trap: functions made in a loop

`with_retries` needs a function that it can call. You create it inside the loop, and there Python has a surprise:

```python
late, bound = [], []
for name in ["alpha", "beta"]:
    late.append(lambda: name)
    bound.append(lambda name=name: name)
print([f() for f in late])
print([f() for f in bound])
```

```output
['beta', 'beta']
['alpha', 'beta']
```

The first version looks up `name` only when it is called, and by then the loop is over. With `name=name`, the value is stored immediately.

`replace` makes a copy of a frozen object with some fields changed. You need it to add the failed models to the reply:

```python
from dataclasses import replace
from messages import Reply

r = Reply("hi", "beta-large", "beta", 3, 2)
print(replace(r, attempts=("alpha-large",)).attempts, r.attempts)
```

```output
('alpha-large',) ()
```

```predict
Q: Alpha rejects a request with 400, because it contains something not allowed. What should the gateway do?
- Ask Beta, perhaps it is less strict >> Sometimes that would even work, and then the same request behaves differently from day to day.
+ Give the error to the caller at once >> The request has to be changed. Asking others costs time and money, and hides the cause.
- Try Alpha again >> It will say the same thing.
```

```build
=== task
Complete `app(req)` inside `make_caller`:

1. One deadline for everything: now + `patience`. Each try gets at most `per_try` seconds, and never more than what is left.
2. Skip a model if the deadline has passed or if its breaker does not `allow` it.
3. Errors that `can_retry`, and `gateway_misconfigured`: `record(False)`, note the model as failed, and go on. All others: `record(True)`, and raise.
4. After an answer: `record(True)`, and return the reply with the failed models in `attempts`.
5. If nobody is left, raise the last error, or 503 `all_down` if there was none.
=== starter
from dataclasses import replace
from errors import GatewayError, can_retry
from retry import with_retries
from routing import candidates
from world import MODELS

def make_caller(routes, adapters, breakers, clock, rand, patience=30.0, per_try=10.0, tries=2):
    def app(req):
        for name in candidates(req, routes):
            provider = MODELS[name]["provider"]
            try:
                return with_retries(lambda left: adapters[provider](req, name, per_try), tries, clock() + patience, clock, rand)
            except GatewayError:
                continue
    return app
=== lines
clock() + patience :: Each model gets a fresh 30 seconds. With three models the caller waits 90. Work the deadline out once, before the loop.
except GatewayError: :: Goes on for **every** error. "Your text is too long" is then sent to each provider in turn, and paid for each time. And nobody tells the breakers anything.
continue :: When the loop ends there is no answer and no error, just `None`. The front door will crash on it.
=== check
The first model answers :: _go().model == "alpha-large" and _go().attempts == ()
Down: the second answers :: (lambda r: (r.model, r.attempts))(_go(alpha=529)) == ("beta-large", ("alpha-large",))
The caller's mistake is not passed around :: _go(alpha=400) == "rejected" and _calls(alpha=400) == ["alpha"]
Our bad key is a reason to move on :: _go(alpha=401).model == "beta-large" and _calls(alpha=401) == ["alpha", "beta"]
All down gives the real reason :: _go(alpha=529, beta=500) == "provider_error"
An open breaker is skipped :: _open("alpha")[0] == "beta-large" and _open("alpha")[1] == ["beta"]
All open :: _open("alpha", "beta") == "all_down"
One deadline for everything :: _slow() <= 30.0
Healthy providers stay healthy :: _state(400) == "closed" and _state(529) == "open"
=== helpers
import world
from adapters import ADAPTERS
from circuit import Breaker
from messages import Request
_REQ = Request("t", "smart", ({"role": "user", "content": "hi"},))
_ROUTES = {"smart": ["alpha-large", "beta-large"]}
def _make(**kw):
    world.calm(); world.TROUBLE.update({k: v for k, v in kw.items() if v})
    b = {n: Breaker(world.clock, 2, 30.0) for n in ("alpha", "beta")}
    return make_caller(_ROUTES, ADAPTERS, b, world.clock, lambda: 1.0), b
def _try(app):
    try: return app(_REQ)
    except GatewayError as e: return e.code
def _go(**kw): return _try(_make(**kw)[0])
def _calls(**kw): _try(_make(**kw)[0]); return [c[0] for c in world.CALLS]
def _open(*names):
    app, b = _make()
    for n in names: b[n].record(False); b[n].record(False)
    r = _try(app); return r if isinstance(r, str) else (r.model, [c[0] for c in world.CALLS])
def _slow():
    app, _ = _make(alpha="slow", beta="slow"); t = world.clock(); _try(app); return world.clock() - t
def _state(status):
    app, b = _make(alpha=status)
    for _ in range(2): _try(app)
    return b["alpha"].state()
=== hint
`last, failed = GatewayError(503, "all_down", ...), []` before the loop. Inside: skip if `not breaker.allow()`. In the `except GatewayError as e`: `if not (can_retry(e) or e.code == "gateway_misconfigured"): breaker.record(True); raise`. Bind the loop variables in the lambda: `lambda left, name=name, provider=provider: ...(req, name, min(per_try, left))`.
=== solution
from dataclasses import replace
from errors import GatewayError, can_retry
from retry import with_retries
from routing import candidates
from world import MODELS

def make_caller(routes, adapters, breakers, clock, rand, patience=30.0, per_try=10.0, tries=2):
    def app(req):
        deadline, failed = clock() + patience, []
        last = GatewayError(503, "all_down", "no provider is available right now", 10)
        for name in candidates(req, routes):
            provider = MODELS[name]["provider"]
            breaker = breakers[provider]
            if clock() >= deadline or not breaker.allow():
                continue
            def once(left, name=name, provider=provider):
                return adapters[provider](req, name, min(per_try, left))
            try:
                reply = with_retries(once, tries, deadline, clock, rand)
            except GatewayError as e:
                if not (can_retry(e) or e.code == "gateway_misconfigured"):
                    breaker.record(True)
                    raise
                breaker.record(False)
                failed.append(name)
                last = e
                continue
            breaker.record(True)
            return replace(reply, attempts=tuple(failed))
        raise last
    return app
```

## What you have now

The second stage: a provider fails, and your users do not notice. In the experiment you can watch it, ten minutes with an outage in the middle.

One piece of advice for real life: always send a little traffic to the second provider, perhaps 1%. Otherwise you find out on the worst possible day that the key there has expired.

So your gateway does not give up. A program that never gives up can become expensive, though.

```play Stage 2, running: ten minutes with an outage
pick what = 529:Alpha says “overloaded”, slow:Alpha does not answer at all, 429:Alpha limits us :: From minute 2 to 7
pick build = all:With retries, fallback and breaker, nobreaker:Without the breaker, none:Stage 1 only :: The gateway
look :: Compare “does not answer at all” with and without the breaker. Everyone gets an answer in both. Look at how long they wait.
===
import world, view
from adapters import ADAPTERS
from circuit import Breaker
from errors import GatewayError
from failover import make_caller
from messages import Request
world.calm(); start = world.clock()
fault = what if what == "slow" else int(what)
world.TROUBLE["alpha"] = lambda now: fault if 120 <= now - start < 420 else None
limit = {"all": 3}.get(build, 10**9)
br = {n: Breaker(world.clock, limit, 30.0) for n in ("alpha", "beta")}
routes = {"smart": ["alpha-large"] if build == "none" else ["alpha-large", "beta-large"]}
app = make_caller(routes, ADAPTERS, br, world.clock, lambda: 0.5, tries=1 if build == "none" else 2)
ok, waits, rows = 0, [], []
for i in range(60):
    world.clock.now = t = start + i * 10
    try: r = app(Request("search", "smart", ({"role": "user", "content": "hi"},))); ok += 1; who = r.provider
    except GatewayError as e: who = "error"
    waits.append(world.clock() - t); rows.append((i * 10 / 60, who))
lanes, at = [], 0
for i in range(1, 61):
    if i == 60 or rows[i][1] != rows[at][1]:
        lanes.append((rows[at][1], at / 6, i / 6, "", "bad" if rows[at][1] == "error" else "good")); at = i
view.lanes(lanes, "Who answered, over ten minutes", 10)
s = sorted(waits)
view.figures([("Answered", f"{ok} of 60", "good" if ok == 60 else "bad"), ("Usual wait", f"{s[30]:.1f} s"), ("Average wait during the outage", f"{sum(waits[12:42]) / 30:.1f} s", "bad" if sum(waits[12:42]) / 30 > 4 else "good")])
```
