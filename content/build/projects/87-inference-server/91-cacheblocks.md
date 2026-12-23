---
title: Share the card's memory in small blocks
stage: The working program
file: cacheblocks.py
gives: Many more people fit on one card, because nobody reserves what they do not use
prod: This is the idea behind vLLM, called paged attention, and it is borrowed from operating systems. Before it, servers reserved the longest possible answer for everyone, and most of the memory stood empty.
deep: inference | self-hosting
---
Every running answer needs a [[kv-cache]] that grows with each token. How long will the answer be? Nobody knows. Reserving the maximum wastes most of the card.

So cut the memory into **blocks** of, say, 16 tokens, and hand out one more only when it is needed. Two people whose prompts begin the same can even **share** the first blocks. This is how a [[prompt-cache]] works inside.

```build
=== task
`Blocks(total, size)`. `start(who, prompt)` takes the blocks for a list of tokens. A **full** block whose content and everything before it is the same as a stored one is shared. It returns the number of shared tokens, or `None` if there is not enough room, and then nothing is taken. `grow(who)` adds one token and returns `False` when a new block is needed and none is free. `stop(who)` gives everything back; a shared block becomes free only when nobody uses it.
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
