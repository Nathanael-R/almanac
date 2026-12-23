---
title: Do not ask the same thing twice
stage: Fast and cheap
file: caching.py
gives: Repeated questions are answered at once, for nothing
prod: Measure the hit rate before you are proud of a cache. FAQ-like traffic reaches 30%, open chat almost 0. Matching *similar* questions (a [[semantic-cache]]) finds more hits and also wrong ones: "cancel my order" and "don't cancel my order" are very similar.
deep: cost-and-latency#Caching answers | cost-and-latency#When does caching pay?
---
The support page asks the model to explain the same 40 error codes all day. The answer does not change, so keep it.

A cache is easy to write and easy to get wrong. The danger is always in the **key**: whatever you leave out, the cache will ignore.

```predict
Q: The key is made of model and messages. Team A and team B send the same question. What is the risk?
- None, the same question has the same answer >> Until the system text or the documents in it differ. And team B can now find out, by the speed of the reply, what team A asked.
+ One team gets an answer made for another >> Put the team in the key. You lose a few hits and never have to explain a leak. That is [[multi-tenancy]] in one line.
```

```build
=== task
Only cache when the request says `cache=True`. The key covers everything that changes the answer, and the team. A hit returns the reply marked `cached=True`. Entries live `ttl` seconds. Keep at most `most` entries and drop the one used longest ago. Do not keep replies that were cut off (`stop` is not `"done"`).
=== starter
import hashlib, json, threading
from collections import OrderedDict
from dataclasses import replace

def cache_key(req) -> str:
    return req.messages[-1]["content"]

def with_cache(app, clock, ttl: float = 3600.0, most: int = 1000):
    kept, lock = OrderedDict(), threading.Lock()
    def layer(req):
        key = cache_key(req)
        if key in kept:
            return kept[key][0]
        reply = app(req)
        kept[key] = (reply, clock())
        return reply
    return layer
=== lines
return req.messages[-1]["content"] :: "And in Lagos?" means something else in every conversation. Use team, model, system, all messages and `max_tokens`, as JSON, and hash it.
return kept[key][0] :: Never too old, and not marked. When someone asks "why is this answer wrong?", you must be able to see that it is from yesterday.
kept[key] = (reply, clock()) :: Grows for ever and one day takes the server down. It also keeps replies that were cut in half, and serves the half for an hour.
=== check
The second time is free :: _n([_q(), _q()]) == 1
Hits are marked :: _two()[1].cached and not _two()[0].cached
Only if asked for :: _n([_q(cache=False)] * 2) == 2
Teams are apart :: _n([_q(), _q(team="b")]) == 2
Everything that matters is in the key :: _n([_q(), _q(model="fast"), _q(system="s"), _q(max_tokens=5), _q(before="x")]) == 5
Old answers expire :: _old() == 2
Half answers are not kept :: _n([_q(), _q()], stop="max_tokens") == 2
The least used goes first :: _least() == [True, False]
=== helpers
from messages import Reply, Request
from world import Clock
def _q(t="hi", team="a", model="smart", system="", max_tokens=100, cache=True, before=None):
    ms = tuple({"role": "user", "content": x} for x in ([before] if before else []) + [t]); return Request(team, model, ms, system, max_tokens, cache)
def _app(stop="done"):
    n = []
    def app(req): n.append(1); return Reply("x", "m", "alpha", 1, 1, stop)
    app.n = n; return app
def _n(qs, stop="done"):
    a = _app(stop); l = with_cache(a, Clock(0.0)); [l(q) for q in qs]; return len(a.n)
def _two():
    l = with_cache(_app(), Clock(0.0)); return [l(_q()) for _ in range(2)]
def _old():
    c, a = Clock(0.0), _app(); l = with_cache(a, c, 60); l(_q()); c.sleep(61); l(_q()); return len(a.n)
def _least():
    l = with_cache(_app(), Clock(0.0), most=2); l(_q("1")); l(_q("2")); l(_q("1")); l(_q("3")); return [l(_q("1")).cached, l(_q("2")).cached]
=== hint
`OrderedDict` has `move_to_end(key)` for "used just now" and `popitem(last=False)` for "remove the oldest". Do both under the lock, but call `app` outside it.
=== solution
import hashlib, json, threading
from collections import OrderedDict
from dataclasses import replace

def cache_key(req) -> str:
    parts = [req.team, req.model, req.system, list(req.messages), req.max_tokens]
    return hashlib.sha256(json.dumps(parts).encode()).hexdigest()

def with_cache(app, clock, ttl: float = 3600.0, most: int = 1000):
    kept, lock = OrderedDict(), threading.Lock()
    def layer(req):
        if not req.cache:
            return app(req)
        key = cache_key(req)
        with lock:
            hit = kept.get(key)
            if hit and clock() - hit[1] < ttl:
                kept.move_to_end(key)
                return replace(hit[0], cached=True)
        reply = app(req)
        if reply.stop == "done":
            with lock:
                kept[key] = (reply, clock())
                kept.move_to_end(key)
                while len(kept) > most:
                    kept.popitem(last=False)
        return reply
    return layer
```

**Where does this layer go?** Outside the spending layer, so a hit costs no money and no coins. If you put it inside, everything still works, and teams are charged a reservation for answers that cost nothing. The order of layers is a decision, and you make it in `gateway.py`.

This is not the provider's [[prompt-cache]]. That one keeps the model's work on the *beginning* of a prompt, and still writes a new answer. You can use both.
