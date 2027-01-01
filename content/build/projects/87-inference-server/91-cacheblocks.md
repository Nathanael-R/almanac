---
title: Share the memory in small blocks
stage: The working program
file: cacheblocks.py
gives: Many more people fit on one card, because nobody reserves what they do not use
prod: vLLM is built on this idea, called paged attention, and it comes from operating systems. Before that, servers set aside room for the longest possible answer for everyone, and most of it was never used.
deep: inference | self-hosting
---
Every running answer needs its part of the [[kv-cache]], and it grows with each token. How long will the answer be? Nobody knows. If you reserve enough for the longest possible one, most of it stays unused, and the card is "full" with five people.

An idea from operating systems helps: divide the memory into small **blocks**, for example for 16 tokens each. Everybody gets only as many as they need right now, and one more when it is full.

## How many blocks does a prompt need?

Round **up**, since a half-full block is also taken. In Python there is a short trick for this, with two minus signs:

```python
for tokens in [1, 16, 17, 32]:
    print(tokens, "tokens ->", -(-tokens // 16), "blocks")
```

```output
1 tokens -> 1 blocks
16 tokens -> 1 blocks
17 tokens -> 2 blocks
32 tokens -> 2 blocks
```

`//` rounds down. With a minus in front, this becomes rounding up.

## Two people, one block

If two prompts begin in the same way, they can **share** the first blocks. You know this from the last lesson, and the same rule applies: the key contains everything from the beginning.

```python
from cacheblocks import Blocks

b = Blocks(10, size=4)
rules = [1, 2, 3, 4]
print("a shares", b.start("a", rules + [7]), "tokens | free:", b.free)
print("b shares", b.start("b", rules + [8]), "tokens | free:", b.free)
b.stop("a")
print("a has gone | free:", b.free)
b.stop("b")
print("b has gone | free:", b.free)
```

```output
a shares 0 tokens | free: 8
b shares 4 tokens | free: 7
a has gone | free: 8
b has gone | free: 10
```

Look at the third line. `a` had two blocks, but only one became free, because the other is still being read by the second person. So for each block there is a counter of how many are using it. It is given back only at 0.

```predict
Q: Nobody checks whether there are enough free blocks before somebody new comes in. What happens on a real card?
- The new one gets fewer >> With half of its memory, no answer can be calculated.
+ The memory overflows, and everybody is thrown out >> "Out of memory" affects the whole program. So check first, and if it is not enough, take nothing at all.
- The card becomes slower >> Unlike your computer, it has nowhere to put things aside.
```

```build
=== task
Three mistakes are in `Blocks`:

1. The key of a block contains only its own tokens. It has to contain everything from the beginning.
2. `start` takes blocks even if there are not enough. Return `None` if `need` is larger than what is free.
3. `stop` releases a block even if somebody else is still using it. Do so only at 0.
=== starter
import itertools

class Blocks:
    def __init__(self, total: int, size: int = 16):
        self.size, self.free = size, total
        self.users, self.known, self.held, self.length = {}, {}, {}, {}
        self.numbers = itertools.count()

    def _new(self) -> int:
        self.free -= 1
        b = next(self.numbers)
        self.users[b] = 1
        return b

    def start(self, who: str, prompt: list[int]) -> int | None:
        keys = []
        for i in range(-(-len(prompt) // self.size)):
            key = tuple(prompt[i * self.size:(i + 1) * self.size])
            keys.append(key if len(key) == (i + 1) * self.size else None)
        need = sum(1 for k in keys if k is None or k not in self.known)
        if False:
            return None
        held, shared = [], 0
        for key in keys:
            if key is not None and key in self.known:
                b = self.known[key]
                self.users[b] += 1
                shared += self.size
            else:
                b = self._new()
                if key is not None:
                    self.known[key] = b
            held.append(b)
        self.held[who], self.length[who] = held, len(prompt)
        return shared

    def grow(self, who: str) -> bool:
        if self.length[who] % self.size == 0:
            if self.free == 0:
                return False
            self.held[who].append(self._new())
        self.length[who] += 1
        return True

    def stop(self, who: str) -> None:
        for b in self.held.pop(who):
            self.users[b] -= 1
            if True:
                del self.users[b]
                self.known = {k: x for k, x in self.known.items() if x != b}
                self.free += 1
        del self.length[who]
=== lines
key = tuple(prompt[i * self.size:(i + 1) * self.size]) :: The same 16 words after a different beginning mean something else. The key needs everything before them.
if False: :: Promises memory that does not exist. A real card stops with "out of memory" and takes everybody with it.
if True: :: Gives a shared block away while somebody else still reads from it.
=== check
Takes what it needs :: _b().start("a", [1] * 5) == 0 and _after([("a", [1, 2, 3, 4, 5])]) == 8
Same beginning is shared :: _pair() == (4, 7)
Same block after another start is not shared :: _other() == 0
Grows only when a block is full :: _grow() == ([True] * 4 + [True], 8)
Says no when it is full :: _full() == (None, 1, False)
Everything comes back, shared ones last :: _stop() == [8, 10]
=== helpers
def _b(n=10): return Blocks(n, 4)
def _after(ps):
    b = _b()
    for w, p in ps: b.start(w, p)
    return b.free
def _pair(): b = _b(); b.start("a", [1, 2, 3, 4, 5]); n = b.start("b", [1, 2, 3, 4, 9]); return n, b.free
def _other(): b = _b(); b.start("a", [1, 2, 3, 4, 7, 7, 7, 7]); return b.start("b", [7, 7, 7, 7, 1])
def _grow(): b = _b(); b.start("a", [1] * 4); return [b.grow("a") for _ in range(4)] + [b.free == 8], b.free
def _full(): b = _b(2); b.start("a", [1] * 4); r = b.start("b", [2] * 9); f = b.free; b.start("c", [3] * 4); return r, f, b.grow("a")
def _stop(): b = _b(); b.start("a", [1, 2, 3, 4, 5]); b.start("b", [1, 2, 3, 4, 9]); b.stop("a"); x = b.free; b.stop("b"); return [x, b.free]
=== hint
Give every block a number. `users[block]` counts who uses it, `known[key]` finds a full block by its content.
=== solution
import itertools

class Blocks:
    def __init__(self, total: int, size: int = 16):
        self.size, self.free = size, total
        self.users, self.known, self.held, self.length = {}, {}, {}, {}
        self.numbers = itertools.count()

    def _new(self) -> int:
        self.free -= 1
        b = next(self.numbers)
        self.users[b] = 1
        return b

    def start(self, who: str, prompt: list[int]) -> int | None:
        keys = []
        for i in range(-(-len(prompt) // self.size)):
            key = tuple(prompt[:(i + 1) * self.size])
            keys.append(key if len(key) == (i + 1) * self.size else None)
        need = sum(1 for k in keys if k is None or k not in self.known)
        if need > self.free:
            return None
        held, shared = [], 0
        for key in keys:
            if key is not None and key in self.known:
                b = self.known[key]
                self.users[b] += 1
                shared += self.size
            else:
                b = self._new()
                if key is not None:
                    self.known[key] = b
            held.append(b)
        self.held[who], self.length[who] = held, len(prompt)
        return shared

    def grow(self, who: str) -> bool:
        if self.length[who] % self.size == 0:
            if self.free == 0:
                return False
            self.held[who].append(self._new())
        self.length[who] += 1
        return True

    def stop(self, who: str) -> None:
        for b in self.held.pop(who):
            self.users[b] -= 1
            if self.users[b] == 0:
                del self.users[b]
                self.known = {k: x for k, x in self.known.items() if x != b}
                self.free += 1
        del self.length[who]
```

## What you have now

A memory manager like the one that made vLLM famous. There it is called "paged attention". Before that, up to 80% of the reserved memory was never used.

Now somebody has to decide who gets these blocks.
