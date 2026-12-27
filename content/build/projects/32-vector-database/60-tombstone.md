---
title: Change and delete
stage: The parts that do the work
file: collection.py
gives: A collection that people can use while it changes
prod: Databases call these deletion markers [[tombstone|tombstones]], and the background cleanup is **vacuum** or **compaction**. Heavy deletes slow search and bloat memory until compaction runs, and for GDPR or privacy deletion requests, always check when the underlying bytes are truly purged.
deep: vector-databases#Living with an index | privacy-and-governance#Delete means everywhere
---
Real documents do not sit still: prices get edited, policies get replaced, and customers ask to delete old files. Ripping a vector straight out of the middle of an index or shifting an array of millions of entries on every single delete is slow and breaks pointers everywhere.

Instead, vector databases borrow an old trick from storage engines: mark the old slot as dead, skip dead slots whenever you return search results, and handle an update (`upsert`) as a delete followed by a fresh insert. Just remember two things: search has to look past enough candidates so dead slots do not leave you short of `k` hits, and you eventually need a `compact` pass to reclaim the wasted space for good.

```build
=== task
`upsert` adds a vector under an id, or replaces the old one. `delete` marks. `search` never returns deleted ones and still returns `k` when enough exist. `compact` really removes them.
=== starter
from flat import search_flat

class Collection:
    def __init__(self):
        self.ids, self.vectors, self.dead = [], [], set()

    def upsert(self, id: str, vector: list[float]) -> None:
        self.ids.append(id)
        self.vectors.append(vector)

    def delete(self, id: str) -> None:
        pass

    def search(self, query, k: int) -> list[str]:
        return [self.ids[i] for i, _ in search_flat(self.vectors, query, k)]

    def compact(self) -> None:
        pass
=== lines
self.ids.append(id) :: **Upsert** means update or insert. Without marking the old one, a changed document appears twice, and one of them is out of date. Users see the old price next to the new one.
def delete :: Put the *position* into `self.dead`. Deleting something unknown should do nothing, so the call can safely be repeated.
search_flat(self.vectors, query, k) :: If three of the ten best are dead, you must fetch more to still return ten: `k + len(self.dead)` is always enough.
=== check
Update replaces :: _c().search([1, 0], 5) == ["b", "a"]
Deleted stays away :: _d().search([1, 0], 5) == ["b"]
Still returns k :: _many().search([1, 0], 2) == ["3", "4"]
Deleting twice is fine :: _d().delete("a") is None and _d().delete("zzz") is None
Compacting really removes :: _compact() == (1, ["b"])
=== helpers
def _c():
    c = Collection(); c.upsert("a", [1, 0]); c.upsert("b", [.9, .1]); c.upsert("a", [0, 1]); return c
def _d():
    c = _c(); c.delete("a"); return c
def _many():
    c = Collection()
    for i in range(6): c.upsert(str(i), [1 - i / 10, i / 10])
    for i in "012": c.delete(i)
    return c
def _compact():
    c = _d(); c.compact(); return len(c.vectors), c.search([1, 0], 5)
=== hint
`delete`: `self.dead |= {i for i, x in enumerate(self.ids) if x == id}`. `upsert` calls `delete` first. `compact` keeps the positions not in `dead`, then empties `dead`.
=== solution
from flat import search_flat

class Collection:
    def __init__(self):
        self.ids, self.vectors, self.dead = [], [], set()

    def upsert(self, id: str, vector: list[float]) -> None:
        self.delete(id)
        self.ids.append(id)
        self.vectors.append(vector)

    def delete(self, id: str) -> None:
        self.dead |= {i for i, x in enumerate(self.ids) if x == id}

    def search(self, query, k: int) -> list[str]:
        hits = search_flat(self.vectors, query, k + len(self.dead))
        return [self.ids[i] for i, _ in hits if i not in self.dead][:k]

    def compact(self) -> None:
        keep = [i for i in range(len(self.ids)) if i not in self.dead]
        self.ids, self.vectors, self.dead = [self.ids[i] for i in keep], [self.vectors[i] for i in keep], set()
```

```work Lena, support
"A customer deleted a contract this morning, and the assistant still quotes it."
- "It takes a while, tell them to wait." >> Until when? Deleting from the main database does nothing to the copy in the index.
+ "The database row is gone, but nobody removed the vector. I'll check the delete path, and the cache." >> A document lives in several places: storage, database, vector index, caches, logs. Deleting means all of them.
- "The model memorised it." >> Models do not learn from being used. It was retrieved.
```
