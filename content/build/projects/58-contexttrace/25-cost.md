---
title: Calculate the price of one answer
stage: Run it for real
file: cost.py
node: trace
gives: You can say what an answer costs before finance asks
prod: Track what each request, customer and feature costs, and put it on the same dashboard as errors and speed. Then you'll notice a bloated prompt the same afternoon, before it turns up on the invoice.
deep: cost-and-latency#A cost review, step by step | choosing-a-model#Cost per completed task | inference#Two phases | self-hosting#What does it cost?
---
"What does this assistant cost us?" If you say "I'd have to look at the invoice", you will be asked again next month. It is better to know the price of **each** answer.

Model providers charge for [[token|tokens]], and there are three kinds with very different prices, given for a **million** each:

| Kind | Example price | What it is |
|---|---|---|
| input | $4.00 | what the model reads |
| cached | $0.40 | the beginning, if it is the same as last time |
| output | $20.00 | what the model writes |

```python
usage = {"input": 1500, "output": 300}
prices = {"input": 4.00, "cached": 0.40, "output": 20.00}
for kind, price in prices.items():
    print(kind, f"${usage.get(kind, 0) * price / 1_000_000:.4f}")
```

```output
input $0.0060
cached $0.0000
output $0.0060
```

The answer has only a fifth of the length of the text that was read, and costs the same. Writing is expensive.

`usage.get(kind, 0)` helps if a kind does not appear. The numbers for `usage` come with every reply from the provider. Take those, and do not estimate.

## Failures cost money too

A cheap model costs 1 cent for each attempt, but only one attempt in three can be used. A better one costs 2 cents and is right every time. Which one is cheaper?

```python
cheap = [(1, False), (1, False), (1, True)]
better = [(2, True), (2, True), (2, True)]
for name, runs in [("cheap", cheap), ("better", better)]:
    good = sum(1 for _, ok in runs if ok)
    print(name, sum(cost for cost, _ in runs) / good, "cents per good answer")
```

```output
cheap 3.0 cents per good answer
better 2.0 cents per good answer
```

The price of the failed attempts belongs in the calculation. The **cost per good answer** is the number to compare models by.

```predict
Q: Your assistant is too expensive. Which change usually saves the most, if the answers are long?
- Shorter questions from the users >> Questions are only a tiny part.
+ Ask for shorter answers >> Writing costs about five times as much as reading. And people like short answers better too.
- Fewer documents in the database >> They cost nothing as long as they do not end up in the prompt.
```

```build
=== task
1. `answer_cost(usage, prices)` should add up all three kinds. A kind that is missing counts as 0.
2. `cost_per_success(runs)` divides the cost of **all** attempts by the number of good ones. If there are none, return `None`.
=== starter
PRICES = {"input": 4.00, "cached": 0.40, "output": 20.00}  # example, dollars per million tokens

def answer_cost(usage: dict[str, int], prices: dict[str, float] = PRICES) -> float:
    return usage["input"] * prices["input"]

def cost_per_success(runs: list[tuple[float, bool]]) -> float | None:
    """runs: (cost, was the answer good?)"""
    good = [cost for cost, ok in runs if ok]
    return sum(good) / len(good)
=== lines
PRICES = :: Keep prices in one place, with a date. They change, usually downwards, and a new model has new ones.
return usage["input"] :: Take the token counts from the provider's reply, which always contains them. Your own estimate drifts, and thinking tokens, which you may never see, are charged as output.
good = [cost :: Failures cost money too. A cheap model that needs three tries can be dearer than a good one that needs one. **Cost per successful task** is the number to compare models by.
=== check
A million input tokens cost the input price :: abs(answer_cost({"input": 1_000_000, "cached": 0, "output": 0}) - 4) < 1e-9
All three parts count :: abs(answer_cost({"input": 1000, "cached": 1000, "output": 1000}) - 0.0244) < 1e-9
Missing parts count as zero :: answer_cost({"output": 0}) == 0 :: `usage.get(kind, 0)`
Failures are paid for :: cost_per_success([(1.0, True), (1.0, False)]) == 2.0
No success has no price :: cost_per_success([(1.0, False)]) is None
=== hint
`sum(usage.get(kind, 0) * price for kind, price in prices.items()) / 1_000_000`
=== solution
PRICES = {"input": 4.00, "cached": 0.40, "output": 20.00}  # example, dollars per million tokens

def answer_cost(usage: dict[str, int], prices: dict[str, float] = PRICES) -> float:
    return sum(usage.get(kind, 0) * price for kind, price in prices.items()) / 1_000_000

def cost_per_success(runs: list[tuple[float, bool]]) -> float | None:
    """runs: (cost, was the answer good?)"""
    good = sum(1 for _, ok in runs if ok)
    return sum(cost for cost, _ in runs) / good if good else None
```

## What you have now

A price for each answer, that you can put next to the time in the trace. Then you notice a prompt that has grown too long on the same day, and not on the invoice.

In the experiment you can design the bill for a whole month. And the cheapest answer is one that has already been given.

```play Design the bill
look :: Which bar would you shorten first?
pick case = normal:5 chunks and a short answer, stuffed:40 chunks, essay:Very long answers :: Each question
pick cached = 0:Nothing, 80:The part that repeats :: From cache
pick daily = 2000:2 000, 20000:20 000 :: Questions a day
===
chunks, out = {"normal": (5, 200), "stuffed": (40, 200), "essay": (5, 2000)}[case]
from cost import answer_cost
import view
inp = 300 + chunks * 60 * 4 // 3
hit = inp * cached // 100
c = answer_cost({"input": inp - hit, "cached": hit, "output": out})
view.figures([("One answer", f"${c:.4f}"), ("A month", f"${c * daily * 30:,.0f}"), ("Input tokens", f"{inp:,}")])
i, h, o = [answer_cost({"input": 0, "cached": 0, "output": 0} | {k: v}) for k, v in (("input", inp - hit), ("cached", hit), ("output", out))]
view.bars([("Reading", i, f"${i:.4f}"), ("Reading, cached", h, f"${h:.4f}"), ("Writing", o, f"${o:.4f}")], "Where the money goes", top=max(i, h, o) or 1)
view.say("Example prices. Look up the current ones for your model.")
```

```work Lena, finance
"Can we run our own model and stop paying per token?"
- "Yes, open models are free." >> The weights are. The GPU costs money every hour, also at night when nobody asks anything.
+ "Only if it's busy enough. Let me compare our monthly bill with a GPU running all day, plus the person who looks after it." >> [[self-hosted|Self-hosting]] often pays at steady high volume, or when data may not leave the building.
- "No, it's too complicated." >> It might be right for you. Show the sum, then decide.
```
