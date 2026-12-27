---
title: Test it before the customers do
stage: The working program
file: cli.py
gives: You know how many people one card can serve before the promise breaks
prod: The classic load-testing trap is a closed loop that waits for one request to finish before sending the next. Real users never coordinate like that: they keep arriving on their own clock, which is how queues suddenly explode.
deep: self-hosting | inference | cost-and-latency
---
"How much traffic can one GPU handle?" has no answer until you pair it with a latency promise: for example, "95 out of 100 users see their first token within 10 turns." As traffic climbs, a server looks calm right up until requests arrive slightly faster than the card finishes them; past that tipping point, a queue forms and wait times skyrocket.

To find true capacity, your load generator must inject new requests on a steady schedule (`every` turns) regardless of whether the engine is already busy, never politely waiting for the previous prompt to finish. Stepping `every` down from 12 toward 1 until p95 wait breaches your `limit` reveals the exact load where your promise still holds.

```build
=== task
`load(engine, every, count)` adds one request each time `every` turns have passed, no matter how full it is, runs until all are done, and returns `{"p95", "per_turn"}`: the 95th percentile of `first - added`, and finished answer tokens per turn. `capacity(make, limit)` tries `every` from 12 down to 1 and returns the smallest one whose p95 stays within `limit`, or `None`. `main` knows `fit BILLIONS BITS CARD_GB TOKENS` and `load PLACES BLOCKS LIMIT`.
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
