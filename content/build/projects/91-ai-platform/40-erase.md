---
title: Delete means everywhere
stage: The parts that do the work
file: erasure.py
gives: A deletion you can prove, even when one part is down
prod: This is the [[right-to-erasure|right to erasure]], and you usually have a month to do it. Whenever someone adds a new place to store data, it has to go on this list. Some teams have a test that fails if it doesn't.
deep: privacy-and-governance#Delete means everywhere | privacy-and-governance#Deleting, as an engineering task
---
A customer leaves and wants everything gone. Everything lies in five places: files, database, vectors, cache, evaluation sets. One of them is down right now. You must delete in the others, come back for the last, and be able to **show** that nothing is left.

```build
=== task
`stores` maps a name to an object with `delete(tenant)` and `count(tenant)`. Delete in all of them, even if one raises. After deleting, **count** to be sure. Return `{"done": bool, "left": {name: reason}}`, where the reason is the error text or `"N left"`. Running it again must be safe.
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
