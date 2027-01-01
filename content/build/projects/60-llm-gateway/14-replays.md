---
title: Idempotency: the same request twice is one request
stage: Nobody spends it all
file: replays.py
gives: A caller can repeat a request safely, without paying twice
prod: You may know this header from Stripe. The keys are kept for about a day in a store that all servers share. A unique index on (team, key) settles who goes first: the request that adds the row is the one that runs.
deep: reliability#Do it once | reliability#Exactly once does not exist
---
A phone sends a request. The answer is written and paid for, and then the train enters a tunnel. The phone never gets the answer, so it sends the request again. You pay twice. And if the request has **done** something, it is done twice.

You cannot see this from the request alone. Perhaps the person really wants to ask the same thing again. So the caller has to help, and gives each intention a name, the [[idempotency-key]]. The same name means the same request:

```python
seen = {}

def door(name, work):
    if name in seen:
        return seen[name], "replayed"
    seen[name] = work()
    return seen[name], "new"

print(door("order-7", lambda: "answer 1"))
print(door("order-7", lambda: "answer 2"))
```

```output
('answer 1', 'new')
('answer 1', 'replayed')
```

The second time, the work is not done at all.

## Four questions that make it difficult

**What if the same name comes with other content?** That is a mistake on the caller's side. Say so (409), instead of sending the wrong answer. For this you store a fingerprint of the body:

```python
import hashlib, json

def mark(body):
    return hashlib.sha256(json.dumps(body, sort_keys=True).encode()).hexdigest()[:12]

print(mark({"a": 1, "b": 2}) == mark({"b": 2, "a": 1}), mark({"a": 1}) == mark({"a": 2}))
```

```output
True False
```

`sort_keys` makes sure that the order of the fields does not matter.

**What if the first one is still running?** Then there is a name, but no answer yet. Say "in progress" (409), and do not start a second one.

**Should errors be stored?** Not if they can pass. Otherwise a short outage would be repeated to the caller for a whole day.

**What if two teams use the same name?** `1` is a popular name. So the caller belongs in the key.

```predict
Q: Why does this layer go around the door, and not around the `app` like the others?
- Because it was written later >> The order in which you write them does not matter.
+ Because it repeats the complete answer, with status and headers >> Also, a repeat costs nothing this way: no budget, no coins, not even reading the body.
- Because the app has no headers >> True, but that is only the practical reason.
```

```build
=== task
Complete `layer(headers, raw)`:

1. Without the header `idempotency-key`: simply call the door.
2. The key consists of the `authorization` header and the name. Do the following under the lock.
3. If there is an entry younger than `ttl`: another body gives 409 `key_reused`. No reply yet gives 409 `in_progress` with `retry-after: 1`. Otherwise return the stored reply, with the header `x-replayed: true`.
4. If there is none, store an entry without a reply. Then call the door, **outside** the lock.
5. Keep replies below 500, except 402 and 429. In all other cases, and after a crash, remove the entry.
=== starter
import hashlib, json, threading
from errors import GatewayError

KEEP_NOT = {402, 429}

def with_replays(door, clock, ttl: float = 86_400.0):
    seen, lock = {}, threading.Lock()
    def layer(headers: dict, raw) -> tuple[int, dict, dict]:
        key = headers.get("idempotency-key")
        if key in seen:
            return seen[key]
        seen[key] = door(headers, raw)
        return seen[key]
    return layer
=== lines
key = headers.get("idempotency-key") :: Without the header this is `None`, and `None` is a key like any other: every request without a header gets the first one's answer. Also put the caller in: two teams may both use the key `1`.
return seen[key] :: Trusts the key alone. If somebody uses it again with other content, they get the wrong answer and no warning. Keep a hash of the body and compare.
seen[key] = door(headers, raw) :: Keeps errors as well. A short outage would be repeated to them for a whole day. And while this line runs, a second request with the same key finds nothing, and starts too.
=== check
Without a key nothing is remembered :: _calls([{}, {}]) == 2
The same key runs once :: _calls([_k("1"), _k("1")]) == 1
And says that it is a repeat :: _twice()[1][1].get("x-replayed") == "true" and _twice()[0][2] == _twice()[1][2]
Another body is a mistake :: _other() == (409, "key_reused")
Another caller is somebody else :: _calls([_k("1"), _k("1", "Bearer b")]) == 2
Still running :: _during() == (409, "in_progress")
Errors are not kept :: _errors(502) == _errors(429) == _errors(402) == 2 and _errors(400) == 1
A crash frees the key :: _crash() == 200
After the time it is forgotten :: _later() == 2
=== helpers
from world import Clock
def _k(k, who="Bearer a"): return {"idempotency-key": k, "authorization": who}
def _door(status=200):
    n = []
    def door(h, raw): n.append(1); return status, {}, {"n": len(n)}
    door.n = n; return door
def _calls(hs, status=200):
    d = _door(status); l = with_replays(d, Clock(0.0)); [l(h, {"x": 1}) for h in hs]; return len(d.n)
def _errors(s): return _calls([_k("1"), _k("1")], s)
def _twice():
    l = with_replays(_door(), Clock(0.0)); return [l(_k("1"), {"x": 1}) for _ in range(2)]
def _short(r): return r[0], r[2]["error"]["code"]
def _other():
    l = with_replays(_door(), Clock(0.0)); l(_k("1"), {"x": 1}); return _short(l(_k("1"), {"x": 2}))
def _during():
    got = []
    def door(h, raw):
        if not got: got.append(None); got[0] = layer(h, raw)
        return 200, {}, {}
    layer = with_replays(door, Clock(0.0)); layer(_k("1"), {"x": 1}); return _short(got[0])
def _crash():
    n = []
    def door(h, raw):
        n.append(1)
        if len(n) == 1: raise ValueError("bug")
        return 200, {}, {}
    l = with_replays(door, Clock(0.0))
    try: l(_k("1"), {})
    except ValueError: pass
    return l(_k("1"), {})[0]
def _later():
    c, d = Clock(0.0), _door(); l = with_replays(d, c); l(_k("1"), {}); c.sleep(90_000); l(_k("1"), {}); return len(d.n)
=== hint
Under the lock: look up, answer with 409 or the kept reply, or put in `{"body": h, "reply": None, "at": clock()}`. Then run the door **outside** the lock, with `finally` removing the entry if nothing was kept. `GatewayError(409, ...)` has a `body()`.
=== solution
import hashlib, json, threading
from errors import GatewayError

KEEP_NOT = {402, 429}

def with_replays(door, clock, ttl: float = 86_400.0):
    seen, lock = {}, threading.Lock()
    def refuse(code, why, headers=None):
        return 409, headers or {}, GatewayError(409, code, why).body()
    def layer(headers: dict, raw) -> tuple[int, dict, dict]:
        name = headers.get("idempotency-key")
        if not name:
            return door(headers, raw)
        key = (headers.get("authorization"), name)
        print_ = hashlib.sha256(json.dumps(raw, sort_keys=True).encode()).hexdigest()
        with lock:
            old = seen.get(key)
            if old and clock() - old["at"] < ttl:
                if old["body"] != print_:
                    return refuse("key_reused", "this idempotency-key was used for another request")
                if old["reply"] is None:
                    return refuse("in_progress", "the first request is still running", {"retry-after": "1"})
                status, head, body = old["reply"]
                return status, {**head, "x-replayed": "true"}, body
            seen[key] = {"body": print_, "reply": None, "at": clock()}
        kept = False
        try:
            reply = door(headers, raw)
            if reply[0] < 500 and reply[0] not in KEEP_NOT:
                seen[key]["reply"], kept = reply, True
            return reply
        finally:
            if not kept:
                seen.pop(key, None)
    return layer
```

## What you have now

The third stage: whatever goes wrong, nobody pays twice, and no team can spend everything. In the experiment, four teams share one provider, and one of them behaves badly.

A database can do the same with a unique index on team and name: the request that manages to add the row is the one that runs. That works for many servers too.

Now that the money is safe, make the gateway fast.

```play Stage 3, running: four teams share one provider
pick what = quiet:A normal afternoon, loop:The data team deploys a loop, tunnel:The mobile app repeats every request :: What happens
pick guard = on:With this stage, off:Without it :: The gateway
look :: Play “The data team deploys a loop” both ways. Look at what happens to the other three teams, and to the bill.
===
import view, world
from adapters import ADAPTERS
from buckets import Buckets
from circuit import Breaker
from errors import GatewayError
from failover import make_caller
from front import handle
from keys import KeyStore
from ledger import Ledger
from prices import cost, dollars
from replays import with_replays
from spending import with_spending
world.calm(); c = world.clock; world.LATENCY.update(alpha=0.0, beta=0.0)
teams = ["search", "mobile", "support", "data"]
routes = {"smart": ["alpha-large", "beta-large"]}
ledger, buckets, ks = Ledger(world.open_db(), c), Buckets(c, 20_000), KeyStore()
for t in teams: ledger.set_cap(t, 160_000)
key = {t: ks.issue(t) for t in teams}
base = make_caller(routes, ADAPTERS, {n: Breaker(c) for n in ADAPTERS}, c, lambda: 0.5)
bill = {t: 0 for t in teams}
minute = []
def provider(req):
    global minute
    minute = [x for x in minute if c() - x < 60]
    if len(minute) >= 150: raise GatewayError(503, "provider_busy", "the company's limit is reached", 5)
    minute.append(c()); r = base(req); bill[req.team] += cost(r.model, r.input, r.output); return r
app = with_spending(provider, ledger, buckets, routes) if guard == "on" else provider
door = lambda h, raw: handle(app, ks, h, raw)
if guard == "on": door = with_replays(door, c)
ok = {t: [0, 0] for t in teams}; why = {}
for s in range(240):
    c.now = 1_000_000 + s
    for t in teams:
        n = (12 if t == "data" and what == "loop" and s > 30 else 1) if (s + teams.index(t)) % 4 == 0 or (t == "data" and what == "loop" and s > 30) else 0
        for i in range(n):
            again = 2 if t == "mobile" and what == "tunnel" else 1
            for _ in range(again):
                st, _h, b = door({"authorization": f"Bearer {key[t]}", "idempotency-key": f"{t}{s}-{i}"}, {"model": "smart", "messages": [{"role": "user", "content": "x" * 2000}], "max_tokens": 300})
                ok[t][1] += 1; ok[t][0] += st == 200
                if st != 200: why[(t, b["error"]["code"])] = why.get((t, b["error"]["code"]), 0) + 1
view.table(["Team", "Asked", "Answered", "Cost", "Refused because"], [(t, ok[t][1], f"{ok[t][0] / max(1, ok[t][1]):.0%}", dollars(bill[t]), ", ".join(f"{n}× {k[1]}" for k, n in why.items() if k[0] == t) or "") for t in teams], "Four minutes")
view.figures([("Bill", dollars(sum(bill.values())))])
```
