---
title: Count money in whole numbers
stage: Nobody spends it all
file: prices.py
gives: The exact cost of an answer, and the most it could have cost
prod: Prices change, and cached input, batch jobs and long prompts have prices of their own. So real gateways keep a price table **with dates**, and store the computed cost with each request. Otherwise last month's report changes when you edit the table.
deep: cost-and-latency#Measure first | cost-and-latency#Unit economics
---
Last month one team left a loop running over a weekend. Nobody noticed until the invoice. This stage makes that impossible, and it begins with knowing what a request costs.

First, how to store money. `0.1 + 0.2` is `0.30000000000000004` in nearly every language. Add up a million requests like that and your books do not match the invoice. So money is counted in **whole units of something small**. We use the millionth of a dollar, the *micro-dollar*.

There is a nice coincidence: 4 dollars per million tokens is exactly 4 micro-dollars per token.

```build
=== task
`cost` returns whole micro-dollars, **rounded up**. `worst_case` is the most a request can cost on one model: its estimated `size` going in, and all of `max_tokens` coming out. `dollars` shows an amount to people, such as `$0.0021`, with four decimals.
=== starter
import math
from messages import Request, size
from world import MODELS

def cost(model: str, input: int, output: int) -> int:
    m = MODELS[model]
    return round((input + output) * m["in"])

def worst_case(req: Request, model: str) -> int:
    return cost(model, size(req), 200)

def dollars(micros: int) -> str:
    return f"${micros / 1000}"
=== lines
(input + output) * m["in"] :: Output costs about five times as much as input. This is the most common mistake in cost estimates. And `round` turns small requests into free ones: a million times nothing is still nothing.
size(req), 200 :: 200 is a typical answer. Here we need the promise that can be kept: the model may write up to `max_tokens`.
=== check
Output has its own price :: cost("alpha-large", 1000, 100) == 6000
Small requests are not free :: cost("alpha-small", 1, 0) == 1
Always a whole number :: type(cost("beta-small", 333, 777)) is int
No drift over a million requests :: sum(cost("alpha-large", 3, 1) for _ in range(1000)) == 32000
The worst case uses max_tokens :: worst_case(Request("t", "smart", ({"role": "user", "content": "x" * 396},), max_tokens=1000), "alpha-large") == 20400
People can read it :: dollars(2100) == "$0.0021" and dollars(12_000_000) == "$12.0000"
=== hint
`math.ceil(round(input * m["in"] + output * m["out"], 6))`. The inner `round` removes the tiny error of the decimal prices before you round up.
=== solution
import math
from messages import Request, size
from world import MODELS

def cost(model: str, input: int, output: int) -> int:
    m = MODELS[model]
    return math.ceil(round(input * m["in"] + output * m["out"], 6))

def worst_case(req: Request, model: str) -> int:
    return cost(model, size(req), req.max_tokens)

def dollars(micros: int) -> str:
    return f"${micros / 1_000_000:.4f}"
```

```play What one request costs
pick shape = chat:A chat message, doc:A 40 page document, agent:One step of a long agent task :: What is sent
look :: For which of the three would a shorter answer save money? For which would it change nothing?
===
import view
from prices import cost, dollars
from world import MODELS
i, o = {"chat": (400, 250), "doc": (30_000, 400), "agent": (90_000, 700)}[shape]
rows = [(n, cost(n, i, o)) for n in MODELS]
top = max(c for _, c in rows)
view.bars([(n, c, dollars(c)) for n, c in rows], f"{i:,} tokens in, {o:,} out", top)
part = cost("alpha-large", 0, o) / cost("alpha-large", i, o)
view.say(f"On alpha-large, {part:.0%} of the cost is the answer and {1 - part:.0%} is what you send.")
```
