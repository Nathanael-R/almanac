---
title: Caching: do not ask the same thing twice
stage: Fast and cheap
file: caching.py
gives: Repeated questions are answered at once, for nothing
prod: Check how often your cache is actually used. With FAQ-style questions it might be 30%, and in open chat it's close to zero. A [[semantic-cache]] also matches *similar* questions, but "cancel my order" and "don't cancel my order" look very similar to it.
deep: cost-and-latency#Caching answers | cost-and-latency#When does caching pay?
---
All day long, the support page asks the model to explain the same 40 error codes. The answers do not change. So keep them, and answer at once, for nothing. This is a [[cache]].

It is quickly written, and just as quickly wrong. The danger is always in the **key**. Whatever you leave out of it, the cache will ignore:

```python
kept = {}

def ask(messages):
    key = messages[-1]
    kept.setdefault(key, f"an answer about {messages[0]}")
    return kept[key]

print(ask(["holidays in Berlin", "And in winter?"]))
print(ask(["bicycles", "And in winter?"]))
```

```output
an answer about holidays in Berlin
an answer about holidays in Berlin
```

Only the last message was in the key. "And in winter?" means something different in every conversation. So everything that can change the answer belongs in it: team, model, system text, **all** messages, and `max_tokens`.

```predict
Q: The key is made of model and messages. Team A and team B send the same question. What is the risk?
- None, the same question has the same answer >> Until the system text or the documents in it differ. And team B can now find out, from the speed of the reply, what team A has asked.
+ One team gets an answer made for another >> Put the team in the key. You lose a few hits, and never have to explain a leak. That is [[multi-tenancy]] in one line.
```

## What should not stay

- **Old answers.** After `ttl` seconds, an entry no longer counts.
- **Too many.** When the cache is full, remove the entry that has not been used for the longest time. An `OrderedDict` keeps the order for you: `move_to_end` for "just used", `popitem(last=False)` for "remove the oldest".
- **Half answers.** If the answer was cut off (`stop` is not `"done"`), you would otherwise serve the half for an hour.

```python
from collections import OrderedDict

kept = OrderedDict(a=1, b=2, c=3)
kept.move_to_end("a")
kept.popitem(last=False)
print(list(kept))
```

```output
['c', 'a']
```

And mark the hits. If somebody asks why an answer is wrong, you should be able to see that it is from yesterday.

```build
=== task
1. `cache_key(req)`: a hash of the JSON of team, model, system, all messages and `max_tokens`.
2. In `layer`: if the request does not say `cache=True`, just call the app.
3. A hit that is younger than `ttl` moves to the end, and is returned as a copy with `cached=True`.
4. Store only replies with `stop == "done"`, and remove the oldest while there are more than `most`. Hold the lock for the dictionary, but not while the app is running.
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

## What you have now

Repeated questions are answered at once, for nothing. This layer belongs **outside** the spending layer, so that a hit needs no money. If you put it inside, everything still works, but teams with an empty budget do not even get stored answers. You decide this order in lesson 21.

Do not confuse this with the provider's [[prompt-cache]]. That one saves work on the **beginning** of a prompt, and still writes a new answer. You can use both.

New answers still take ten seconds. But they can **feel** faster.
