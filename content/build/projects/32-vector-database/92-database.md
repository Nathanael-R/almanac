---
title: One database from all your parts
stage: The working program
file: database.py
gives: Fast search over old vectors, exact search over new ones, filters that hold
prod: Real databases do this too. New vectors go into a small unindexed part that's searched one by one, and a background job adds them to the index later. That's why search can be slow for a while after a big import.
deep: vector-databases | embeddings
---
Three facts pull in different directions. An index makes search fast, but building it takes long. New vectors arrive all the time. And they must be found **at once**.

So a search looks in two places: the index for everything up to the last build, and one by one through the **tail** that came after it. Then it keeps the best of both.

```build
=== task
`upsert(id, vector, meta)` checks the vector (right size, finite, not all zeros), writes the journal, then changes memory. `delete(id)` says whether there was something. `search(query, k, where)` returns `[(id, score, meta)]`. With `where`, check every living vector exactly. With an index, take candidates from the index plus the whole tail. Never return a deleted one. `compact()` forgets the dead, in the journal too.
=== starter
import math
from clusters import build_index
from flat import search_flat
from journal import Journal
from points import unit
from probing import search_index

class Database:
    def __init__(self, path: str, size: int):
        self.size, self.journal = size, Journal(path)
        self._clear()
        for record in self.journal.read():
            self._apply(record)

    def _clear(self) -> None:
        self.ids, self.vectors, self.metas, self.at, self.dead = [], [], [], {}, set()
        self.index, self.covered = None, 0

    def _apply(self, r: dict) -> None:
        if r["id"] in self.at:
            self.dead.add(self.at.pop(r["id"]))
        if r["op"] == "put":
            self.at[r["id"]] = len(self.ids)
            self.ids.append(r["id"])
            self.vectors.append(r["vector"])
            self.metas.append(r["meta"])

    def _checked(self, vector) -> list[float]:
        if len(vector) != self.size:
            raise ValueError(f"This database holds vectors of {self.size} numbers, got {len(vector)}")
        if not all(math.isfinite(x) for x in vector) or not any(vector):
            raise ValueError("A vector needs normal numbers, and not only zeros")
        return unit(vector)

    def upsert(self, id: str, vector: list[float], meta: dict | None = None) -> None:
        record = {"op": "put", "id": id, "vector": self._checked(vector), "meta": meta or {}}
        self._apply(record)
        self.journal.write(record)

    def delete(self, id: str) -> bool:
        if id not in self.at:
            return False
        self.journal.write({"op": "delete", "id": id})
        self._apply({"op": "delete", "id": id})
        return True

    def build(self, groups: int) -> None:
        self.index, self.covered = build_index(self.vectors, groups), len(self.vectors)

    def search(self, query: list[float], k: int, where: dict | None = None, probes: int = 4) -> list[tuple[str, float, dict]]:
        query = self._checked(query)
        if where:
            look = [i for i in self.at.values() if any(self.metas[i].get(f) == v for f, v in where.items())]
        elif self.index:
            found, _ = search_index(self.index, self.vectors, query, k + len(self.dead), probes)
            look = [i for i in found if i not in self.dead]
        else:
            look = list(self.at.values())
        return [(self.ids[look[i]], round(score, 4), self.metas[look[i]]) for i, score in search_flat([self.vectors[i] for i in look], query, k)]

    def compact(self) -> None:
        alive = [{"op": "put", "id": self.ids[i], "vector": self.vectors[i], "meta": self.metas[i]} for i in sorted(self.at.values())]
        self.journal.replace(alive)
        self._clear()
        for r in alive:
            self._apply(r)
=== lines
self._apply(record) :: Memory first, journal second. If the write fails, people find something that is gone tomorrow. Journal first.
found :: Only the index. What was added since the last build cannot be found.
any(self.metas[i].get(f) == v for f, v in where.items()) :: One matching field is enough here. With `tenant` and `year` you would see other tenants.
=== check
Finds the nearest :: _in(lambda d: [h[0] for h in d.search([1, 0.1], 2)]) == ["a", "b"]
A second upsert replaces :: _in(lambda d: (d.upsert("a", [0, -1], {}), [h[0] for h in d.search([1, 0], 3)])[1]) == ["b", "c", "a"]
Survives a restart :: _again() == (["b", "c"], True)
Bad vectors are refused :: [_bad(v) for v in ([1], [0, 0], [float("nan"), 1])] == ["ValueError"] * 3
A filter needs every field :: _in(lambda d: [h[0] for h in d.search([1, 0], 9, {"t": "x", "y": 1})]) == ["a"]
New vectors are found before a rebuild :: _tail() == "new"
Deleted ones stay away, with an index too :: _dead() is True
A failed write changes nothing :: _full_disk() == ["a", "b", "c"]
Compact shrinks the journal :: _compact() == (3, ["a", "b", "c"])
=== helpers
import os, tempfile
def _in(fn, fill=True):
    with tempfile.TemporaryDirectory() as t:
        d = Database(os.path.join(t, "db"), 2)
        if fill: d.upsert("a", [1, 0], {"t": "x", "y": 1}); d.upsert("b", [1, 1], {"t": "x", "y": 2}); d.upsert("c", [0, 1], {"t": "z", "y": 1})
        try: return fn(d)
        finally: d.journal.close()
def _again():
    def go(d):
        gone = d.delete("a"); d.journal.close(); e = Database(d.journal.path, 2)
        try: return [h[0] for h in e.search([1, 0.5], 5)], gone
        finally: e.journal.close()
    return _in(go)
def _bad(v):
    def go(d):
        try: d.upsert("x", v, {})
        except ValueError: return "ValueError"
    return _in(go)
def _many(d):
    for i in range(60): d.upsert(f"p{i}", [math.cos(i / 10), math.sin(i / 10)], {})
    d.build(6)
def _tail(): return _in(lambda d: (_many(d), d.upsert("new", [5, 0.5], {}), d.search([5, 0.5], 1)[0][0])[2], False)
def _dead(): return _in(lambda d: (_many(d), d.delete("p0"), "p0" not in [h[0] for h in d.search([1, 0], 5)] and len(d.search([1, 0], 5)) == 5)[2], False)
def _full_disk():
    def go(d):
        def no(r): raise OSError("disk full")
        d.journal.write = no
        try: d.upsert("z", [1, 0], {})
        except OSError: pass
        return sorted(h[0] for h in d.search([1, 0], 9))
    return _in(go)
def _compact(): return _in(lambda d: ([d.upsert("a", [1, 0], {}) for _ in range(5)], d.compact(), (len(d.journal.read()), sorted(h[0] for h in d.search([1, 0], 9))))[2])
=== hint
Ask the index for `k + len(self.dead)` results, because some of them may be dead. The final ranking of all candidates is one `search_flat`.
=== solution
import math
from clusters import build_index
from flat import search_flat
from journal import Journal
from points import unit
from probing import search_index

class Database:
    def __init__(self, path: str, size: int):
        self.size, self.journal = size, Journal(path)
        self._clear()
        for record in self.journal.read():
            self._apply(record)

    def _clear(self) -> None:
        self.ids, self.vectors, self.metas, self.at, self.dead = [], [], [], {}, set()
        self.index, self.covered = None, 0

    def _apply(self, r: dict) -> None:
        if r["id"] in self.at:
            self.dead.add(self.at.pop(r["id"]))
        if r["op"] == "put":
            self.at[r["id"]] = len(self.ids)
            self.ids.append(r["id"])
            self.vectors.append(r["vector"])
            self.metas.append(r["meta"])

    def _checked(self, vector) -> list[float]:
        if len(vector) != self.size:
            raise ValueError(f"This database holds vectors of {self.size} numbers, got {len(vector)}")
        if not all(math.isfinite(x) for x in vector) or not any(vector):
            raise ValueError("A vector needs normal numbers, and not only zeros")
        return unit(vector)

    def upsert(self, id: str, vector: list[float], meta: dict | None = None) -> None:
        record = {"op": "put", "id": id, "vector": self._checked(vector), "meta": meta or {}}
        self.journal.write(record)
        self._apply(record)

    def delete(self, id: str) -> bool:
        if id not in self.at:
            return False
        self.journal.write({"op": "delete", "id": id})
        self._apply({"op": "delete", "id": id})
        return True

    def build(self, groups: int) -> None:
        self.index, self.covered = build_index(self.vectors, groups), len(self.vectors)

    def search(self, query: list[float], k: int, where: dict | None = None, probes: int = 4) -> list[tuple[str, float, dict]]:
        query = self._checked(query)
        if where:
            look = [i for i in self.at.values() if all(self.metas[i].get(f) == v for f, v in where.items())]
        elif self.index:
            found, _ = search_index(self.index, self.vectors, query, k + len(self.dead), probes)
            look = [i for i in found + list(range(self.covered, len(self.ids))) if i not in self.dead]
        else:
            look = list(self.at.values())
        return [(self.ids[look[i]], round(score, 4), self.metas[look[i]]) for i, score in search_flat([self.vectors[i] for i in look], query, k)]

    def compact(self) -> None:
        alive = [{"op": "put", "id": self.ids[i], "vector": self.vectors[i], "meta": self.metas[i]} for i in sorted(self.at.values())]
        self.journal.replace(alive)
        self._clear()
        for r in alive:
            self._apply(r)
```

```play What an index buys, and what a tail costs
look :: Watch how many vectors are compared for one search. When would you rebuild the index?
pick state = none:No index, fresh:Index just built, tail:Many new vectors since :: The database
===
import os, tempfile, view
import database, flat
from points import VECTORS, QUERIES
with tempfile.TemporaryDirectory() as t:
    d = database.Database(os.path.join(t, "db"), len(VECTORS[0]))
    d.journal.write = lambda r: None
    for i, v in enumerate(VECTORS):
        if i == 2000 and state != "none": d.build(40)
        if i < 2000 or state != "fresh": d.upsert(f"v{i}", v, {})
    seen, real = [0], database.search_flat
    exact = [i for i, _ in real(d.vectors, d._checked(QUERIES[0]), 10)]
    def count(vs, q, k): seen[0] += len(vs); return real(vs, q, k)
    database.search_flat = count
    inside = 0
    if d.index:
        import probing
        _, inside = probing.search_index(d.index, d.vectors, d._checked(QUERIES[0]), 10, 4)
    got = [h[0] for h in d.search(QUERIES[0], 10)]
    database.search_flat = real
    d.journal.close()
right = len(set(got) & {f"v{i}" for i in exact})
view.figures([["Vectors stored", len(d.ids), ""], ["Compared", inside + seen[0], ""], ["Of the true top 10", right, "good" if right > 8 else ""]])
```
