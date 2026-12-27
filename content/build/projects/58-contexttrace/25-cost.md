---
title: Know the price of one answer
stage: Run it for real
file: cost.py
node: trace
gives: You can say what an answer costs before finance asks
prod: Mature AI teams track cost per request, per customer, and per feature right beside error rates and latency on their main dashboard, so a sudden prompt bloat or retry storm shows up the same afternoon, not on next month's invoice.
deep: cost-and-latency#A cost review, step by step | choosing-a-model#Cost per completed task | inference#Two phases | self-hosting#What does it cost?
---
Model providers bill per million [[token|tokens]], and the three buckets on your invoice have very different price tags. Fresh input tokens are relatively cheap, repeated prefix tokens served from the [[prompt-cache|cache]] cost a tiny fraction of that, and generated output tokens are often around five times pricier than input. A single Q&A turn might cost less than a cent, yet at 20,000 questions a day, small habits like stuffing 40 chunks into every prompt add up to a full salary.

There is one more twist when comparing models: failed attempts still cost money. A cheaper model that takes two or three retries to produce a valid answer can end up pricier per *good* answer than a stronger model that nails it on the first try.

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

```build
=== task
`answer_cost` adds the three parts, with prices per **million** tokens. `cost_per_success` divides the cost of **all** attempts by the number of good answers, and returns `None` if there are none.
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

```work Lena, finance
"Can we run our own model and stop paying per token?"
- "Yes, open models are free." >> The weights are. The GPU costs money every hour, also at night when nobody asks anything.
+ "Only if it's busy enough. Let me compare our monthly bill with a GPU running all day, plus the person who looks after it." >> [[self-hosted|Self-hosting]] often pays at steady high volume, or when data may not leave the building.
- "No, it's too complicated." >> It might be right for you. Show the sum, then decide.
```
