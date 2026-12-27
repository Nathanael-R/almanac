---
title: People move house
stage: The parts that do the work
file: memorystore.py
gives: What is true now, and what used to be
prod: Keeping the old row and giving it an end date is called **bitemporal** or "slowly changing" data. One day support will ask, "Why did the assistant say Lagos on the 12th?", and you'll be able to check.
deep: memory#A table you can defend | memory#State that survives a crash
---
On day 1 she lives in Lagos, on day 20 in Accra. Overwriting is simple and loses the past. Adding makes two truths. The good way: the new fact **replaces** the old one, and the old one stays in the history. And every fact knows its **source**.

```build
=== task
`put` adds a fact. If the current value is the same, only its `seen` day changes. If it differs, the old one gets `until = day`. `current` returns facts without an end. `history` returns all for a key, oldest first. `forget` removes a key **with its history**, or everything about the user.
=== starter
class Memory:
    def __init__(self):
        self.facts = []

    def put(self, user: str, key: str, value: str, day: int, source: str) -> None:
        self.facts.append({"user": user, "key": key, "value": value, "day": day, "seen": day, "until": None, "source": source})

    def current(self, user: str) -> list[dict]:
        return [f for f in self.facts if f["user"] == user]

    def history(self, user: str, key: str) -> list[dict]:
        return [f for f in self.facts if f["user"] == user and f["key"] == key]

    def forget(self, user: str, key: str | None = None) -> None:
        for f in self.current(user):
            f["until"] = 0
=== lines
"source": source :: The sentence it came from. When a user says "I never told you that!", you can show it, or find out that a document said it.
self.facts.append( :: Look for the current one first. Hearing "I live in Accra" ten times should give one fact with a fresh `seen`, not ten.
f["until"] = 0 :: That hides it. A person who asks you to forget means **delete**. Here the history has to go too, and in production also backups, logs and vectors.
=== check
Replaces :: _city(_m()) == ["Accra"]
Remembers the past :: [(f["value"], f["until"]) for f in _m().history("a", "city")] == [("Lagos", 20), ("Accra", None)]
The same again adds nothing :: _same() == (1, 9)
Forgetting is real :: _forget() == []
Other users keep theirs :: _others() == ["Oslo"]
=== helpers
def _m():
    m = Memory(); m.put("a", "city", "Lagos", 1, "s"); m.put("b", "city", "Oslo", 2, "s"); m.put("a", "city", "Accra", 20, "s"); return m
def _city(m): return [f["value"] for f in m.current("a")]
def _same():
    m = Memory(); m.put("a", "x", "1", 1, "s"); m.put("a", "x", "1", 9, "s"); return len(m.facts), m.facts[0]["seen"]
def _forget():
    m = _m(); m.forget("a", "city"); return m.history("a", "city")
def _others():
    m = _m(); m.forget("a"); return [f["value"] for f in m.facts]
=== hint
`old = next((f for f in self.current(user) if f["key"] == key), None)`. Forget: keep everything except `f["user"] == user and key in (None, f["key"])`.
=== solution
class Memory:
    def __init__(self):
        self.facts = []

    def put(self, user: str, key: str, value: str, day: int, source: str) -> None:
        old = next((f for f in self.current(user) if f["key"] == key), None)
        if old and old["value"] == value:
            old["seen"] = day
            return
        if old:
            old["until"] = day
        self.facts.append({"user": user, "key": key, "value": value, "day": day, "seen": day, "until": None, "source": source})

    def current(self, user: str) -> list[dict]:
        return [f for f in self.facts if f["user"] == user and f["until"] is None]

    def history(self, user: str, key: str) -> list[dict]:
        return [f for f in self.facts if f["user"] == user and f["key"] == key]

    def forget(self, user: str, key: str | None = None) -> None:
        self.facts = [f for f in self.facts if not (f["user"] == user and key in (None, f["key"]))]
```
