---
title: When facts change: keep a history
stage: The parts that do the work
file: memorystore.py
gives: What is true now, and what used to be
prod: Keeping the old row and giving it an end date is called **bitemporal** or "slowly changing" data. One day support will ask, "Why did the assistant say Lagos on the 12th?", and you'll be able to check.
deep: memory#A table you can defend | memory#State that survives a crash
---
On day 1 Amara lives in Lagos, on day 20 in Accra. What do you do with the old fact?

- **Overwrite it.** That is simple, but the past is lost. If somebody asks "Why did the assistant say Lagos on day 12?", nobody can answer.
- **Add the new one.** Then there are two truths, and you are back where you started.
- **End the old one, and add the new one.** Now you know what is true, and what used to be.

The third way needs one more field: `until`, the day on which a fact stopped being true. As long as it is `None`, the fact is current.

```python
facts = [
    {"key": "city", "value": "Lagos", "day": 1, "until": 20},
    {"key": "city", "value": "Accra", "day": 20, "until": None},
]
print("now:    ", [f["value"] for f in facts if f["until"] is None])
print("history:", [(f["value"], f["day"], f["until"]) for f in facts])
```

```output
now:     ['Accra']
history: [('Lagos', 1, 20), ('Accra', 20, None)]
```

## Hearing the same thing again

If she says ten times that she lives in Accra, there should be one fact, and not ten. But it is useful to know that it was confirmed recently. So there is a second date, `seen`, the last day on which you heard it. In the next lesson it helps to choose.

To find the current fact, `next` is practical. It returns the first match, or the second value if there is none:

```python
facts = [{"key": "city", "value": "Accra"}]
print(next((f for f in facts if f["key"] == "city"), None))
print(next((f for f in facts if f["key"] == "name"), None))
```

```output
{'key': 'city', 'value': 'Accra'}
None
```

## Forgetting is something else

When a fact changes, the old one stays in the history. When a person says "forget it", that is different. Then it must really be gone, including the history. Many laws demand exactly that.

Each fact also has a `source`, which says where it came from. If somebody says "I never told you that!", you can check.

```predict
Q: Somebody asks to be forgotten. The code sets `until = 0` for all their facts. The assistant does not mention them any more. Is that enough?
- Yes, nobody sees them now >> Not in the chat. But they are still in the database, and in every copy of it.
+ No, they are only hidden >> Whoever asks you to delete expects that the data is gone. In production, backups, logs and search indexes are part of it.
- Yes, if you tell the person >> You would be telling them something that is not true.
```

```build
=== task
1. `put`: if the current value is the same, only set `seen` to `day`. If it is different, set `until = day` on the old fact, and add the new one.
2. `current`: only facts of this user without an end.
3. `forget`: really remove a key with its whole history. Without a key, remove everything about this user.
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

## What you have now

A memory that knows what is true, and what used to be. Because each fact has a date and a source, every claim of the assistant can be explained.

After a few months, there may be hundreds of facts. Which of them belong in the next answer?
