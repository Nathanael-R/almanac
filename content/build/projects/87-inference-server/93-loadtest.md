---
title: A load test: how much can it take?
stage: The working program
file: cli.py
gives: You know how many people one card can serve before the promise breaks
prod: A common mistake is to wait for one reply before you send the next request. Real people don't take turns. They all keep arriving, and that's when the queue gets long.
deep: self-hosting | inference | cost-and-latency
---
"How many people can this server handle?" There is no answer to this. The right question is: how many, if 95 out of 100 are to see their first word within 10 rounds? Without a promise about the waiting time, there is no limit, because everybody gets an answer some day.

## Send without waiting

The most common mistake in load tests looks harmless: send a request, wait for the answer, send the next one. This way there is never more than one person on the way. Real people do not take turns. They come when they come, even if it is full:

```python
for every, seconds in [(4, 3), (3, 3), (2, 3)]:
    free_at, waits = 0, []
    for n in range(6):
        arrives = n * every
        start = max(arrives, free_at)
        waits.append(start - arrives)
        free_at = start + seconds
    print(f"one every {every}, each takes {seconds}: waiting {waits}")
```

```output
one every 4, each takes 3: waiting [0, 0, 0, 0, 0, 0]
one every 3, each takes 3: waiting [0, 0, 0, 0, 0, 0]
one every 2, each takes 3: waiting [0, 1, 2, 3, 4, 5]
```

In the first two cases, nobody waits. In the third, people come only a little faster, and the queue grows without end. It does not get worse gradually. It tips over. This is why a server can look quite relaxed at 80% load, and be unusable at 100%.

## Look at the slow ones

The average hides the unlucky ones. So take the [[p95]]: the waiting time that 95 out of 100 people do not exceed:

```python
from tail import percentile

waits = [1] * 18 + [40, 50]
print("average:", sum(waits) / len(waits), "| p95:", percentile(waits, 95))
```

```output
average: 5.4 | p95: 40
```

## Find the limit

Begin with little traffic and increase it, until the promise breaks. The last value at which it still held is the capacity.

```predict
Q: For the test, somebody uses the same prompt a thousand times. The result is wonderful. Why should you not believe it?
- Because a thousand is not enough >> It would not get better with a million.
+ Because the prompts share their blocks >> They have the same beginning, so they need hardly any memory. Real people ask different things. A test must be as untidy as real life.
- Because the server learns the answer >> It does not learn, but it does reuse.
```

```build
=== task
1. `load` waits politely until nobody is running. Send a new request whenever `every` rounds have passed, no matter how full it is.
2. `capacity` compares with a promise that is a hundred times too generous. Use `limit` itself.
=== starter
from cacheblocks import Blocks
from engine import Engine
from gpumemory import cache_gb, people_at_once, weights_gb
from tail import percentile

USAGE = """python run.py fit BILLIONS BITS CARD_GB TOKENS   how many people fit on a card? (shape of an 8B model)
python run.py load PLACES BLOCKS LIMIT            how much traffic before the promise breaks?"""

def load(engine, every: int, count: int = 60) -> dict:
    sent = 0
    while sent < count or engine.waiting or engine.running:
        if not engine.running and sent < count:
            engine.add(f"p{sent}", [sent * 1000 + x for x in range(16 + sent * 7 % 32)], 8 + sent * 5 % 16)
            sent += 1
        engine.tick()
    waited = [l["first"] - l["added"] for l in engine.log.values()]
    return {"p95": percentile(waited, 95), "per_turn": sum(j["n"] for j in engine.jobs.values()) / engine.now}

def capacity(make, limit: int) -> int | None:
    best = None
    for every in range(12, 0, -1):
        if load(make(), every)["p95"] > limit * 100:
            break
        best = every
    return best

def main(argv: list[str]) -> int:
    try:
        match argv:
            case ["fit", billions, bits, card, tokens]:
                weights, each = weights_gb(float(billions), int(bits)), cache_gb(32, 8, 128, int(tokens))
                print(f"Weights {weights:.1f} GB, {each:.2f} GB per person: {people_at_once(float(card), weights, each)} people at once")
            case ["load", places, blocks, limit]:
                make = lambda: Engine(int(places), Blocks(int(blocks), 16))
                for every in (12, 8, 6, 4, 3, 2, 1):
                    r = load(make(), every)
                    print(f"a request every {every:2} turns: p95 wait {r['p95']:4} turns, {r['per_turn']:.1f} tokens per turn")
                best = capacity(make, int(limit))
                print(f"The promise holds up to one request every {best} turns." if best else "The promise cannot be kept.")
            case _:
                print(USAGE)
                return 2
    except (ValueError, ZeroDivisionError) as e:
        print(f"Error: {e}")
        return 1
    return 0
=== lines
if not engine.running and sent < count: :: Waits politely until the server is free. It will never see a queue, and the result looks wonderful.
if load(make(), every)["p95"] > limit * 100: :: The promise has to be the one you gave.
=== check
Little traffic, no wait :: load(_e(), 12)["p95"] <= 2
Heavy traffic builds a queue :: load(_e(), 1)["p95"] > 20
A stricter promise means less traffic :: capacity(_e, 3) >= capacity(_e, 60)
More places carry more :: capacity(lambda: Engine(8, Blocks(200, 16)), 5) < capacity(lambda: Engine(1, Blocks(200, 16)), 5) if capacity(lambda: Engine(1, Blocks(200, 16)), 5) else True
Impossible promise :: capacity(_e, 0) is None
Fits a real model :: "8 people" in _do(["fit", "8", "16", "48", "24000"])[1]
Codes :: [_do([])[0], _do(["fit", "a", "b", "c", "d"])[0], _do(["load", "4", "60", "10"])[0]] == [2, 1, 0]
=== helpers
import contextlib, io
def _e(): return Engine(4, Blocks(60, 16))
def _do(a):
    b = io.StringIO()
    with contextlib.redirect_stdout(b): c = main(a)
    return c, b.getvalue()
=== hint
Call `engine.add` before `tick`. Different prompts, please: identical ones would share their blocks and flatter the result.
=== solution
from cacheblocks import Blocks
from engine import Engine
from gpumemory import cache_gb, people_at_once, weights_gb
from tail import percentile

USAGE = """python run.py fit BILLIONS BITS CARD_GB TOKENS   how many people fit on a card? (shape of an 8B model)
python run.py load PLACES BLOCKS LIMIT            how much traffic before the promise breaks?"""

def load(engine, every: int, count: int = 60) -> dict:
    sent = 0
    while sent < count or engine.waiting or engine.running:
        if engine.now % every == 0 and sent < count:
            engine.add(f"p{sent}", [sent * 1000 + x for x in range(16 + sent * 7 % 32)], 8 + sent * 5 % 16)
            sent += 1
        engine.tick()
    waited = [l["first"] - l["added"] for l in engine.log.values()]
    return {"p95": percentile(waited, 95), "per_turn": sum(j["n"] for j in engine.jobs.values()) / engine.now}

def capacity(make, limit: int) -> int | None:
    best = None
    for every in range(12, 0, -1):
        if load(make(), every)["p95"] > limit:
            break
        best = every
    return best

def main(argv: list[str]) -> int:
    try:
        match argv:
            case ["fit", billions, bits, card, tokens]:
                weights, each = weights_gb(float(billions), int(bits)), cache_gb(32, 8, 128, int(tokens))
                print(f"Weights {weights:.1f} GB, {each:.2f} GB per person: {people_at_once(float(card), weights, each)} people at once")
            case ["load", places, blocks, limit]:
                make = lambda: Engine(int(places), Blocks(int(blocks), 16))
                for every in (12, 8, 6, 4, 3, 2, 1):
                    r = load(make(), every)
                    print(f"a request every {every:2} turns: p95 wait {r['p95']:4} turns, {r['per_turn']:.1f} tokens per turn")
                best = capacity(make, int(limit))
                print(f"The promise holds up to one request every {best} turns." if best else "The promise cannot be kept.")
            case _:
                print(USAGE)
                return 2
    except (ValueError, ZeroDivisionError) as e:
        print(f"Error: {e}")
        return 1
    return 0
```

## What you have built

A model server: it calculates what fits, serves many at once, shares its memory, never overflows, and knows its own limit. Download the project, call `python run.py load 4 60 10`, and look at where it tips over.

Should you run your own model now? Ask first how busy the card would be at night. If it works for only a fifth of the time, each token costs five times as much. This share is called [[utilization]], and it decides the price.

The server is running. How do you find out that something is wrong with it, before your users do? This is what the next project is about, **Know that it is broken before your users do**.
