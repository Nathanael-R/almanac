---
title: Somebody else answers
stage: Stays up
file: failover.py
gives: A provider goes down, and your users do not notice
prod: Test the [[fallback]] every week with real traffic, for example by sending 1% to the second provider all the time. A plan B that never runs is broken on the day you need it: the key has expired, or the prompt never worked on that model.
deep: reliability#Circuit breakers and fallbacks | reliability#Rehearse
---
Now put the last three files together: go down the list of candidates, skip the ones whose breaker is open, retry each a little, and move on when it stays broken.

The result is the innermost `app`. All the layers of the next stages will be wrapped around it.

```build
=== task
`make_caller` returns `app(req)`. All candidates share one deadline: now + `patience`. Each try gets at most `per_try` seconds. Failures that `can_retry` count against the breaker, and so does `gateway_misconfigured`; then go on to the next model. An answer or any other error counts as healthy, and that error goes straight to the caller. The reply lists in `attempts` the models that failed first. If nobody is left: raise the last error, or 503 `all_down` if every breaker was open.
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
