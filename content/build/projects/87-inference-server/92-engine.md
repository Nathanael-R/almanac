---
title: The scheduler: one token for everybody
stage: The working program
file: engine.py
gives: One loop that serves everybody at once, and never runs out of memory
prod: vLLM, TGI and SGLang all have a loop like this one. When your provider feels slow, your request is probably sitting in `waiting`.
deep: inference | self-hosting | reliability
---
Here is the heart of the server. One round of its loop is called a `tick`:

1. **Let in.** Whoever is waiting may come in, in order, if a place and enough blocks are free.
2. **One token for everybody** who is running.
3. **Let out.** Whoever is finished leaves and gives the blocks back.

Watch three people on a card with two places:

```python
from cacheblocks import Blocks
from engine import Engine

e = Engine(2, Blocks(8, 4))
for name, n in [("a", 2), ("b", 4), ("c", 1)]:
    e.add(name, [ord(name)] * 3, n)
for _ in range(4):
    e.tick()
    print("tick", e.now, "| running:", e.running, "| waiting:", e.waiting)
print({name: (log["first"], log["done"]) for name, log in e.log.items()})
```

```output
tick 1 | running: ['a', 'b'] | waiting: ['c']
tick 2 | running: ['b'] | waiting: ['c']
tick 3 | running: ['b'] | waiting: []
tick 4 | running: [] | waiting: []
{'a': (1, 2), 'b': (1, 4), 'c': (3, 3)}
```

The list shows who is left **after** each round. `c` waits until a has finished, gets its token in round 3, and is gone at once. The numbers at the end are the rounds of the first and the last token.

## If the memory runs out in the middle

The answers grow, and suddenly there is no free block. Then somebody has to step back: their blocks are released, and later they begin again.

```predict
Q: Three answers are running: one for 200 rounds, one for 50, one for 3. Who has to step back?
- The one with 200, since it has had the most time >> All of its work would be lost, and it would probably never finish.
+ The one with 3, since it loses the least >> The last to come is the first to go. And in the queue it goes to the **front**, so that it does not have to wait behind everybody again.
- All of them, to be fair >> Then nothing at all is achieved.
```

The running ones are in a list, in the order in which they came. The youngest is at the end:

```python
running, waiting = ["a", "b", "c"], ["d", "e"]
youngest = running[-1]
running.remove(youngest)
waiting.insert(0, youngest)
print(running, waiting)
```

```output
['a', 'b'] ['c', 'd', 'e']
```

`insert(0, ...)` puts something at the front, and `append` at the back.

## If somebody closes the window

Then nobody needs the answer any more. `cancel` takes them off the list. But their blocks have to be released as well, or the card slowly fills up with answers for people who left long ago.

```build
=== task
Three mistakes are in the `Engine`:

1. `cancel` does not release the blocks of a running request. Use `self.blocks.stop(name)`.
2. `_step_back` sends the oldest one away. It should be the youngest.
3. The one who steps back goes to the end of the queue. They should go to the front.
=== starter
class Engine:
    def __init__(self, places: int, blocks):
        self.places, self.blocks, self.most = places, blocks, blocks.free * blocks.size
        self.waiting, self.running, self.jobs, self.log, self.now = [], [], {}, {}, 0

    def add(self, name: str, prompt: list[int], n: int) -> None:
        if len(prompt) + n > self.most:
            raise ValueError(f"{len(prompt) + n} tokens never fit, the card holds {self.most}")
        self.jobs[name] = {"prompt": prompt, "n": n, "made": 0}
        self.log[name] = {"added": self.now, "first": None, "done": None, "pushed": 0}
        self.waiting.append(name)

    def cancel(self, name: str) -> None:
        if name in self.running:
            self.running.remove(name)
            return
            self.blocks.stop(name)
        if name in self.waiting:
            self.waiting.remove(name)

    def _step_back(self) -> str:
        youngest = self.running[0]
        self.running.remove(youngest)
        self.blocks.stop(youngest)
        self.jobs[youngest]["made"] = 0
        self.log[youngest]["pushed"] += 1
        self.waiting.append(youngest)
        return youngest

    def tick(self) -> None:
        self.now += 1
        while self.waiting and len(self.running) < self.places:
            if self.blocks.start(self.waiting[0], self.jobs[self.waiting[0]]["prompt"]) is None:
                break
            self.running.append(self.waiting.pop(0))
        for name in list(self.running):
            if name not in self.running:
                continue
            while not self.blocks.grow(name):
                if self._step_back() == name:
                    break
            if name not in self.running:
                continue
            job, log = self.jobs[name], self.log[name]
            job["made"] += 1
            log["first"] = log["first"] or self.now
            if job["made"] >= job["n"]:
                log["done"] = self.now
                self.running.remove(name)
                self.blocks.stop(name)
=== lines
youngest = self.running[0] :: Pushes back the one who has worked longest. With bad luck nobody ever finishes.
return :: The user closed the window, but their memory stays taken. After a few hundred of these the server is "full" with nobody on it.
self.waiting.append(youngest) :: The one who was pushed back goes behind everybody who came later, again and again.
=== check
Serves two at once :: _run([("a", 3, 2), ("b", 3, 2)])["b"]["done"] == 2
A third waits for a place :: _run([("a", 3, 2), ("b", 3, 4), ("c", 3, 1)])["c"]["first"] == 3
Steps back when memory runs out, and still finishes :: _tight() == (True, True, 0)
Nothing stays behind :: _left() == 4
Refuses what can never fit :: _never() == "ValueError"
A cancelled one frees its place :: _cancel() == (6, ["b"])
Everyone finishes under heavy load :: all(r["done"] for r in _run([(f"p{i}", 3 + i % 5, 2 + i % 7) for i in range(30)], 3, 6).values())
=== helpers
from cacheblocks import Blocks
def _run(rs, places=2, total=6):
    e = Engine(places, Blocks(total, 4))
    for i, (n, p, k) in enumerate(rs): e.add(n, [i * 100 + x for x in range(p)], k)
    for _ in range(500):
        if not e.waiting and not e.running: break
        e.tick()
    _run.e = e; return e.log
def _tight(): l = _run([("a", 4, 8), ("b", 4, 8)], 2, 4); return all(r["done"] for r in l.values()), l["b"]["pushed"] > 0, l["a"]["pushed"]
def _left(): _tight(); return _run.e.blocks.free
def _never():
    try: Engine(2, Blocks(2, 4)).add("a", [1] * 5, 9)
    except ValueError as x: return type(x).__name__
def _cancel(): e = Engine(1, Blocks(6, 4)); e.add("a", [1] * 5, 9); e.add("b", [2] * 5, 9); e.tick(); e.cancel("a"); return e.blocks.free, e.waiting
=== hint
Go through a **copy** of `running`, and skip whoever stepped back meanwhile. Whoever is `youngest` may be the very one you are trying to grow.
=== solution
class Engine:
    def __init__(self, places: int, blocks):
        self.places, self.blocks, self.most = places, blocks, blocks.free * blocks.size
        self.waiting, self.running, self.jobs, self.log, self.now = [], [], {}, {}, 0

    def add(self, name: str, prompt: list[int], n: int) -> None:
        if len(prompt) + n > self.most:
            raise ValueError(f"{len(prompt) + n} tokens never fit, the card holds {self.most}")
        self.jobs[name] = {"prompt": prompt, "n": n, "made": 0}
        self.log[name] = {"added": self.now, "first": None, "done": None, "pushed": 0}
        self.waiting.append(name)

    def cancel(self, name: str) -> None:
        if name in self.running:
            self.running.remove(name)
            self.blocks.stop(name)
            return
        if name in self.waiting:
            self.waiting.remove(name)

    def _step_back(self) -> str:
        youngest = self.running[-1]
        self.running.remove(youngest)
        self.blocks.stop(youngest)
        self.jobs[youngest]["made"] = 0
        self.log[youngest]["pushed"] += 1
        self.waiting.insert(0, youngest)
        return youngest

    def tick(self) -> None:
        self.now += 1
        while self.waiting and len(self.running) < self.places:
            if self.blocks.start(self.waiting[0], self.jobs[self.waiting[0]]["prompt"]) is None:
                break
            self.running.append(self.waiting.pop(0))
        for name in list(self.running):
            if name not in self.running:
                continue
            while not self.blocks.grow(name):
                if self._step_back() == name:
                    break
            if name not in self.running:
                continue
            job, log = self.jobs[name], self.log[name]
            job["made"] += 1
            log["first"] = log["first"] or self.now
            if job["made"] >= job["n"]:
                log["done"] = self.now
                self.running.remove(name)
                self.blocks.stop(name)
```

## What you have now

A server that serves many at the same time and never lets its memory overflow. vLLM and SGLang have such a loop at their centre. If your provider is slow one day, you now know where your request is: in `waiting`.

In the experiment you can find the point at which more places no longer help. For a real customer, you have to know this point beforehand.

```play A busy hour on one card
look :: More places help until memory is full. After that, people are pushed back and everybody gets slower. Find that point.
pick places = 2:2 places, 6:6 places, 16:16 places :: Served at once
pick memory = 40:Large card, 14:Small card :: Memory
===
import view
from cacheblocks import Blocks
from engine import Engine
from tail import percentile
e = Engine(places, Blocks(memory, 16))
for i in range(40): e.add(f"p{i}", [i * 1000 + x for x in range(20 + i * 7 % 30)], 10 + i * 13 % 50)
while (e.waiting or e.running) and e.now < 5000: e.tick()
ls = e.log.values()
view.figures([["All 40 served after", f"{e.now} turns", ""], ["Typical wait for the first word", percentile([l["first"] for l in ls], 50), ""], ["Slowest 5%", percentile([l["first"] for l in ls], 95), ""], ["Pushed back", sum(l["pushed"] for l in ls), "bad" if any(l["pushed"] for l in ls) else "good"]])
```
