---
title: Reuse an answer without leaking it
stage: Run it for real
file: cache.py
node: protect
gives: Repeated questions are instant, and never cross customers
prod: You'd use Redis for this. The key needs the tenant, the prompt version and the index version. Leave out the tenant and one customer can see another's answer. Leave out a version and people get old answers.
deep: cost-and-latency#When does caching pay? | cost-and-latency#Caching answers | memory#Remembering safely
---
Forty people ask about leave every Monday. Answer once, keep it, hand it out: a [[cache]]. It is a few lines of code, with two famous ways to go wrong. You serve an answer that is no longer true, or one that belongs to somebody else.

```play What is in the key?
check tenant = off :: Tenant
check version = off :: Document version
select event = Globex asks the same question, handbook changes to 30 days :: Then
===
import view
def key(t, v): return ("how much leave?",) + ((t,) if tenant else ()) + ((v,) if version else ())
store = {key("acme", 1): "Acme: 25 days [1]"}
who = ("globex", 1) if event.startswith("Globex") else ("acme", 2)
hit = store.get(key(*who))
truth = "Globex: 28 days" if who[0] == "globex" else "Acme: 30 days"
view.message("Key", str(key(*who)))
view.message("Answer", hit or f"(not cached, so asked again) {truth}", "bad" if hit else "good")
view.say(("One customer was shown another's document." if who[0] == "globex" else "Out of date, and very fast.") if hit else "Different situation, different key.", "bad" if hit else "good")
```

```build
=== task
Finish the class. The key must contain tenant, question (ignoring capitals and extra spaces), document version and prompt version. Entries older than `ttl` seconds do not count. When there are more than `size` entries, throw out the one **used longest ago**.
=== starter
import time
from collections import OrderedDict

class AnswerCache:
    def __init__(self, size: int = 1000, ttl: float = 3600, clock=time.time):
        self.size, self.ttl, self.clock = size, ttl, clock
        self.items = OrderedDict()

    def key(self, tenant, question, doc_version, prompt_version):
        return question

    def get(self, *parts):
        item = self.items.get(self.key(*parts))
        return item[1] if item else None

    def put(self, answer, *parts):
        self.items[self.key(*parts)] = (self.clock(), answer)
=== lines
def key(self :: Ask: "what could make this answer different?" All of it goes in the key. Whoever asks counts too: if two people in one company may see different documents, their permissions belong in here as well.
ttl: float :: **Time to live**. A safety net for changes you did not think of. The version in the key handles the ones you did. Clearing old entries is **invalidation**, and it is known as one of the hard problems of programming for good reason.
OrderedDict :: Remembers order. Move an entry to the end when it is used and the front is always the least recently used: an **LRU** cache. In production this usually lives in Redis, so that all your servers share it.
self.items[self.key :: Think about what not to store: refusals, errors, half answers. Cache one outage and you serve it for an hour.
=== check
Same question, same answer :: (lambda c: (c.put("25", "acme", "How many days?", 1, 1), c.get("acme", "how many  days?", 1, 1))[1])(AnswerCache()) == "25" :: `" ".join(question.lower().split())`
Another tenant gets nothing :: (lambda c: (c.put("25", "acme", "q", 1, 1), c.get("globex", "q", 1, 1))[1])(AnswerCache()) is None
A new document version gets nothing :: (lambda c: (c.put("25", "acme", "q", 1, 1), c.get("acme", "q", 2, 1))[1])(AnswerCache()) is None
Old entries expire :: _expired() is None :: Compare `self.clock() - saved_at` with `self.ttl`.
The least recently used goes first :: _lru() == (True, False) :: `move_to_end(key)` in `get`, `popitem(last=False)` in `put`.
=== helpers
def _expired():
    now = [0]
    c = AnswerCache(ttl=10, clock=lambda: now[0])
    c.put("a", "t", "q", 1, 1); now[0] = 11
    return c.get("t", "q", 1, 1)
def _lru():
    c = AnswerCache(size=2)
    c.put("a", "t", "a", 1, 1); c.put("b", "t", "b", 1, 1); c.get("t", "a", 1, 1); c.put("c", "t", "c", 1, 1)
    return c.get("t", "a", 1, 1) == "a", c.get("t", "b", 1, 1) == "b"
=== hint
Return a tuple from `key`. In `get`: not there or too old gives None, otherwise `move_to_end` and return. In `put`: store, `move_to_end`, then `while len(self.items) > self.size: self.items.popitem(last=False)`.
=== solution
import time
from collections import OrderedDict

class AnswerCache:
    def __init__(self, size: int = 1000, ttl: float = 3600, clock=time.time):
        self.size, self.ttl, self.clock = size, ttl, clock
        self.items = OrderedDict()

    def key(self, tenant, question, doc_version, prompt_version):
        return tenant, " ".join(question.lower().split()), doc_version, prompt_version

    def get(self, *parts):
        key = self.key(*parts)
        item = self.items.get(key)
        if not item or self.clock() - item[0] > self.ttl:
            self.items.pop(key, None)
            return None
        self.items.move_to_end(key)
        return item[1]

    def put(self, answer, *parts):
        key = self.key(*parts)
        self.items[key] = (self.clock(), answer)
        self.items.move_to_end(key)
        while len(self.items) > self.size:
            self.items.popitem(last=False)
```

```work Kofi, backend
"Why not a [[semantic-cache]]? Match questions by meaning, get far more hits."
- "Great idea, let's do it." >> "Can I carry leave over?" and "Can I not carry leave over?" are neighbours. One of them gets the wrong answer.
+ "More hits and more wrong ones. Exact match first, and we measure how many questions really repeat." >> If only 3% repeat, no cache of any kind is worth the risk.
- "Caching is never safe with AI." >> It is safe when the key contains everything that matters.
```
