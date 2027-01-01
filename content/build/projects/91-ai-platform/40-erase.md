---
title: Deletion: gone means gone everywhere
stage: The parts that do the work
file: erasure.py
gives: A deletion you can prove, even when one part is down
prod: This is the [[right-to-erasure|right to erasure]], and you usually have a month to do it. Whenever someone adds a new place to store data, it has to go on this list. Some teams have a test that fails if it doesn't.
deep: privacy-and-governance#Delete means everywhere | privacy-and-governance#Deleting, as an engineering task
---
A customer leaves. They demand that you delete everything, and in Europe they have a right to it ([[right-to-erasure]]). Usually you have a month.

"Delete" sounds like one line. But where is the data? In the database. In the files. In the search index. In the cache. And in the collection of test questions that a colleague put together last summer. Five places, and one of them is not reachable at the moment.

## Do not stop at the first problem

```python
def files(): return "deleted"
def index(): raise ConnectionError("index is down")
def cache(): return "deleted"

for name, delete in [("files", files), ("index", index), ("cache", cache)]:
    try:
        print(name, delete())
    except Exception as e:
        print(name, "FAILED:", e)
```

```output
files deleted
index FAILED: index is down
cache deleted
```

Without `try`, it would stop at the index. The cache would never be reached, and the customer would be half deleted. Nobody would know which half.

## Trust nobody, count

The command to delete ran without an error. Is the data gone? Not necessarily. Perhaps there was an old format that the command does not know. Or the cache was filled again at the same moment. So ask afterwards: **how many are still there?**

```predict
Q: The program reports `{"done": True}` after calling all the `delete` functions. The customer asks for proof. What do you have?
- The report, which is proof >> It proves that commands were sent.
+ Nothing, until you have counted >> "Sent" and "gone" are two different things. Only a check that finds 0 is worth something.
- The log of the database >> And the other four places?
```

In Python, `try` can also have an `else`. It runs only if there was no error:

```python
for left in [0, 2]:
    try:
        n = left
    except Exception as e:
        print("error", e)
    else:
        print("all gone" if n == 0 else f"{n} left")
```

```output
all gone
2 left
```

If something is left over, start the whole thing again tomorrow. That does no harm, because deleting something twice changes nothing.

```build
=== task
`erase_tenant(tenant, stores)` believes that everything went well.

1. Go through all stores, even if one raises an error. Note the text of the error under the name of the store.
2. After deleting, call `count(tenant)`. If something is left, note `"2 left"`.
3. Return `{"done": ..., "left": {...}}`. It is only `done` if nothing is left.
=== starter
def erase_tenant(tenant: str, stores: dict) -> dict:
    for name, store in stores.items():
        store.delete(tenant)
    return {"done": True, "left": {}}
=== lines
store.delete(tenant) :: The first store that is down stops everything after it. The customer is half deleted, and nobody knows which half.
return {"done": True :: "The command ran" does not mean "the data is gone". A cache may be filled again, a delete may miss an old format. Ask each store how many are left.
=== check
Deletes everywhere :: _run()[0] == {"done": True, "left": {}} and _run()[1] == [0, 0, 0]
Goes on when one is down :: _run(down="b")[0] == {"done": False, "left": {"b": "b is down"}} and _run(down="b")[1][2] == 0
Checks what is left :: _run(sticky="c")[0]["left"] == {"c": "2 left"}
The second try finishes :: _again() == {"done": True, "left": {}}
=== helpers
class _Store:
    def __init__(self, name): self.name, self.n, self.down, self.sticky = name, 3, False, False
    def delete(self, t):
        if self.down: raise ConnectionError(f"{self.name} is down")
        self.n = 2 if self.sticky else 0
    def count(self, t): return self.n
def _mk(down=None, sticky=None):
    s = {n: _Store(n) for n in "abc"}
    if down: s[down].down = True
    if sticky: s[sticky].sticky = True
    return s
def _run(**k):
    s = _mk(**k); return erase_tenant("acme", s), [x.n for x in s.values()]
def _again():
    s = _mk(down="b"); erase_tenant("acme", s); s["b"].down = False; return erase_tenant("acme", s)
=== hint
`try: store.delete(tenant); n = store.count(tenant)`, `except Exception as e: left[name] = str(e)`, `else: if n: left[name] = f"{n} left"`.
=== solution
def erase_tenant(tenant: str, stores: dict) -> dict:
    left = {}
    for name, store in stores.items():
        try:
            store.delete(tenant)
            n = store.count(tenant)
        except Exception as e:
            left[name] = str(e)
        else:
            if n:
                left[name] = f"{n} left"
    return {"done": not left, "left": left}
```

## What you have now

A deletion that you can prove, and that can be repeated until it is complete. The difficult part is the list of places. Some teams have a test that fails if somebody creates a new store and does not add it here.

Customers can come, work, and leave again. Meanwhile, your product moves on.
