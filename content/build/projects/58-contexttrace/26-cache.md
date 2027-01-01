---
title: Cache answers without leaking them
stage: Run it for real
file: cache.py
node: protect
gives: Repeated questions are instant, and never cross customers
prod: You'd use Redis for this. The key needs the tenant, the prompt version and the index version. Leave out the tenant and one customer can see another's answer. Leave out a version and people get old answers.
deep: cost-and-latency#When does caching pay? | cost-and-latency#Caching answers | memory#Remembering safely
---
Every Monday, forty people ask how many days of leave they have. Each time, your system searches, reads and writes the same answer. Why not remember it? A [[cache]] is a few lines of code. It is also one of the easiest ways of showing somebody something wrong, or something secret.

## What belongs in the key?

A cache is a dictionary, and the whole difficulty is in its key. Ask yourself: **what could make this answer different?** All of that belongs in it.

```python
store = {}
store["how much leave?"] = "Acme: 25 days"
print("Globex asks:", store.get("how much leave?"))

store = {}
store[("acme", "how much leave?", "v1")] = "Acme: 25 days"
print("Globex asks:", store.get(("globex", "how much leave?", "v1")))
print("new handbook:", store.get(("acme", "how much leave?", "v2")))
```

```output
Globex asks: Acme: 25 days
Globex asks: None
new handbook: None
```

In the first version, Globex gets the answer for Acme. In the second, both cases find nothing, and the question is answered afresh. That is right.

So the key consists of the customer, the question, the version of the documents, and the version of the prompt. For the question, ignore capitals and extra spaces, so that more questions match.

## Two limits

**Age.** Even with a good key, an entry should not live for ever. The time after which it no longer counts is called the **time to live**.

**Size.** When the cache is full, something has to go. The best candidate is the entry that has not been used for the longest time. An `OrderedDict` helps, because it remembers the order. If you move an entry to the end whenever it is used, the oldest one is always at the front:

```python
from collections import OrderedDict

items = OrderedDict(a=1, b=2, c=3)
items.move_to_end("a")
print(list(items))
print(items.popitem(last=False), list(items))
```

```output
['b', 'c', 'a']
('b', 2) ['c', 'a']
```

"a" was just used, so it moves to the end. When space is needed, "b" goes.

```predict
Q: Somebody suggests: "Let us also match questions with a **similar meaning**. Then we get many more hits." What is the risk?
- It gets slower >> A little. That is not the real problem.
+ "Can I carry leave over?" and "Can I not carry leave over?" are very similar >> One of them would get the wrong answer. So begin with exact questions, and measure how often they are repeated at all.
- There is none if the similarity is high enough >> These two are extremely similar.
```

```build
=== task
1. `key` returns a tuple of the tenant, the cleaned question, the document version and the prompt version.
2. `get` returns `None` if there is no entry or if it is older than `ttl`, and removes it in that case. Otherwise it moves the entry to the end.
3. `put` stores the entry, moves it to the end, and removes the oldest ones while there are more than `size`.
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

## What you have now

A cache that is fast and keeps things apart. Remember also what should **not** go in: errors and half answers. If you store an outage, you will serve it for an hour.

A cache helps with many equal questions. What if one customer sends an enormous number of different ones?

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

```work Kofi, backend
"Why not a [[semantic-cache]]? Match questions by meaning, get far more hits."
- "Great idea, let's do it." >> "Can I carry leave over?" and "Can I not carry leave over?" are neighbours. One of them gets the wrong answer.
+ "More hits and more wrong ones. Exact match first, and we measure how many questions really repeat." >> If only 3% repeat, no cache of any kind is worth the risk.
- "Caching is never safe with AI." >> It is safe when the key contains everything that matters.
```
