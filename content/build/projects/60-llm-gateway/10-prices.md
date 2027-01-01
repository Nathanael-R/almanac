---
title: Count money in whole numbers
stage: Nobody spends it all
file: prices.py
gives: The exact cost of an answer, and the most it could have cost
prod: Prices change, and cached input, batch jobs and long prompts are priced differently. Keep a **date** with each price, and save what each request cost when it ran. Otherwise last month's report changes when you update a price.
deep: cost-and-latency#Measure first | cost-and-latency#Unit economics
---
Last month, one team left a loop running over the weekend. Nobody noticed, until the invoice came. This stage makes that impossible. It begins with the question of what a single request costs.

## Computers cannot count cents exactly

```python
print(0.1 + 0.2)
total = 0
for _ in range(1000):
    total += 0.1
print(total)
```

```output
0.30000000000000004
99.9999999999986
```

Numbers with a decimal point are stored with tiny errors. Over a million requests they add up, and your books do not match the invoice. So money is counted in **whole units of something small**. Banks use cents. A single token costs much less than a cent, so you use the millionth of a dollar, the **micro-dollar**.

That fits nicely with the prices, which are given per million tokens: 4 dollars for a million tokens are exactly 4 micro-dollars for one.

```python
from world import MODELS

m = MODELS["alpha-large"]
print("in:", m["in"], "out:", m["out"])
print("1000 in, 100 out:", 1000 * m["in"] + 100 * m["out"], "micro-dollars")
```

```output
in: 4.0 out: 20.0
1000 in, 100 out: 6000.0 micro-dollars
```

The output costs five times as much for each token. If you forget this, your estimate is far too low.

## Always round up

If you round normally, a very small request costs 0. A million times nothing is still nothing, and that is not what the invoice says. So round up:

```python
import math

print(round(0.1), math.ceil(0.1))
print(math.ceil(3 * 0.1 * 10), math.ceil(round(3 * 0.1 * 10, 6)))
```

```output
0 1
4 3
```

The second line shows why there is a `round` inside: the tiny error would otherwise turn 3 into 4.

```predict
Q: You want to know, **before** a request is sent, whether there is enough money for it. What do you calculate with for the answer?
- With a typical length, such as 200 tokens >> It is right on average. But the budget must hold for a long answer too.
+ With `max_tokens`, the most that is allowed >> Only this limit is guaranteed. Whatever is left over is given back afterwards.
- With zero, since the answer does not exist yet >> Then you have left out the expensive part.
```

```build
=== task
1. `cost(model, input, output)`: whole micro-dollars, with both prices, rounded up. Use `math.ceil(round(..., 6))`.
2. `worst_case(req, model)`: the estimated `size` going in, and **all** of `max_tokens` coming out.
3. `dollars(micros)`: an amount for people, with four decimals, such as `$0.0021`.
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

## What you have now

The exact price of a request, and the highest it can reach. In production, keep a date with each price, and save what a request cost **when it ran**. Otherwise last month's report changes as soon as you enter a new price.

`worst_case` may seem pessimistic. The next lesson shows what it is for.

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
