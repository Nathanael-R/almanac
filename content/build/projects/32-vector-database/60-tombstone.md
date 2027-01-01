---
title: Update and delete with tombstones
stage: The parts that do the work
file: collection.py
gives: A collection that people can use while it changes
prod: The markers are called [[tombstone|tombstones]], and the clean-up is **vacuum** or **compaction**. Until it runs, deleted vectors still take up memory and slow down search. If someone asks you to delete their data under GDPR, find out when it's really gone from the disk.
deep: vector-databases#Living with an index | privacy-and-governance#Delete means everywhere
---
Prices change, contracts end, and customers ask you to delete their data. In a list, deleting something from the middle moves everything after it. All positions change, and every group and every friend in your index then points to the wrong vector.

## Mark, do not remove

So a deleted entry stays where it is and gets a marker that says "dead". Such a marker is called a [[tombstone]]. The search skips it. Positions never change:

```python
ids = ["a", "b", "c"]
dead = {1}
print([x for i, x in enumerate(ids) if i not in dead])
print("c is still at position", ids.index("c"))
```

```output
['a', 'c']
c is still at position 2
```

## Update means delete and add

If a document is changed, mark the old entry as dead and add the new one at the end. This operation is called **upsert**, from *update* and *insert*: it does the right thing whether the id exists or not. If you forget to mark the old one, the user sees the old price next to the new one.

## Enough results

If the search finds ten and three of them are dead, only seven are left. So fetch more. With `k + len(dead)` there are always enough, even if every dead one is among the best.

## Clean up some time

The dead entries take up space, and each search has to step over them. From time to time you rebuild the list without them. This is called **compaction**:

```python
ids, dead = ["a", "b", "c", "d"], {0, 2}
keep = [i for i in range(len(ids)) if i not in dead]
print([ids[i] for i in keep])
```

```output
['b', 'd']
```

Afterwards all positions are new, and an index has to be built again. That is why this is not done after every deletion.

```predict
Q: Somebody asks you to delete their data. You call `delete`, and the search no longer finds it. Is the data gone?
- Yes, nobody can find it any more >> Not through the search. But the entry is still there.
+ No, only after compaction >> The marker hides it, but the numbers are still stored. For a legal request, that difference matters.
- No, it can never be removed >> Compaction does remove it.
```

```build
=== task
Four things are missing in `Collection`:

1. `delete` puts the position of the id into `self.dead`. An unknown id does nothing.
2. `upsert` marks an existing entry with the same id as dead before it adds the new one.
3. `search` fetches enough results, leaves out the dead ones, and returns at most `k`.
4. `compact` keeps only living entries, and then `dead` is empty.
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

## What you have now

A collection that can change while people use it. Large databases do it in the same way, and call the clean-up *vacuum* or *compaction*.

All of it lives in memory, though. Pull the plug, and everything is gone.

```work Lena, support
"A customer deleted a contract this morning, and the assistant still quotes it."
- "It takes a while, tell them to wait." >> Until when? Deleting from the main database does nothing to the copy in the index.
+ "The database row is gone, but nobody removed the vector. I'll check the delete path, and the cache." >> A document lives in several places: storage, database, vector index, caches, logs. Deleting means all of them.
- "The model memorised it." >> Models do not learn from being used. It was retrieved.
```
