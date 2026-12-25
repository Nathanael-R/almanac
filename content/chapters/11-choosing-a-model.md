---
title: Choosing a model
part: Working with models
minutes: 13
summary: Turn "which model is best?" into a table you can defend, using your own examples.
book: 4:179-200
terms: model selection benchmarks open source build buy leaderboard
---
## Start from requirements

Write these down first. They eliminate most of the list.

- **Must have**: context length, image input, tool use, region, data terms, licence.
- **Quality**: the pass rate you need on your own cases.
- **Latency**: time to first word, and total time, at the 95th percentile.
- **Cost**: per completed task, not per token.

```flow The selection funnel
Hard limits | remove what cannot work -> Public scores | shortlist three to five -> Your own cases | the only ranking that counts -> Live trial | a slice of real traffic
```

## Why public benchmarks are not enough

Leaderboard questions leak into training data. A two-point gap may be noise. And the benchmark tests exam questions while you need polite refunds in Portuguese. Use benchmarks to build a shortlist, then decide with your own evals.

## Cost per completed task

A model at a third of the price that fails 20% of the time, with every failure costing a person ten minutes, is the expensive one.

```python run Compare on the number that matters
models = {
    "small":  {"cost": 0.002, "success": 0.80},
    "medium": {"cost": 0.010, "success": 0.93},
    "large":  {"cost": 0.040, "success": 0.96},
}
human_fix = 1.50     # cost of a person repairing one failure
for name, m in models.items():
    total = m["cost"] + (1 - m["success"]) * human_fix
    print(f"{name:7s} call ${m['cost']:.3f}   real cost ${total:.3f}")
```

Change `human_fix` to 0.01, the price of an automatic retry. The winner changes. That one number is worth asking your product manager about.

## Hosted API or your own weights?

| | Hosted API | Open weights you run |
|---|---|---|
| Start | Minutes | Weeks |
| Quality ceiling | Usually highest | Closing, varies by task |
| Cost | Per token, falls over time | Per GPU hour, used or idle |
| Data | Contract and region terms | Stays with you |
| Version changes | On their schedule | On yours |
| You are on call for | Your app | Your app and the GPUs |

Common reasons to self-host: strict data rules, steady high volume, a fine-tuned small model, or running at the edge. "It will be cheaper" is only true if the GPUs stay busy.

## More than one model

Real systems mix them: a cheap model to classify, a strong one for hard answers, an embedder and a reranker. Before building a router, test the strong model at a lower effort setting. One model means one prompt to maintain and one cache.

```note production Expect replacement
Models are retired, often with a few months' notice. Pin an exact version, keep the name in configuration, and own an evaluation set. With those, a migration is a day of work. Without them it is a quarter.
```

```note contexttrace Logical model names, failover, and cheap-first cascades
In **LLM gateway**, callers never hardcode provider model IDs. `routing.py` (`candidates`) maps stable purpose names like `fast` or `smart` to ordered real models and filters out any whose context window cannot fit the request plus `max_tokens`. `failover.py` (`make_caller`) walks that list past tripped circuit breakers, while `spending.py` (`admit`, `with_spending`) checks team rate buckets and reserves worst-case budget first. For single-task cost savings, **Sorter**'s `cascade.py` (`cascade`) routes confident items cheaply and escalates only uncertain ones.
```

## Run a bake-off in one afternoon

1. Take 50 to 100 cases from your evaluation set. Over-represent the hard ones.
2. Pick three to five candidates: your current model, the strongest you could afford, the cheapest that might do, and one from another provider.
3. Use the *same plain prompt* for all. Then allow each an hour of tuning. A prompt polished for one model for six months makes every other look bad.
4. Record for each case: pass or fail, tokens, cost, time to first token, total time.
5. Make the table below, and read the cases where models disagree.

```python run Which candidates are worth considering?
# pass rate, cost per case in cents, 95th percentile seconds
models = {
    "A large":        (0.95, 4.0, 14), "A large, low effort": (0.93, 1.6, 6),
    "A medium":       (0.90, 1.5, 7),  "A small":  (0.79, 0.2, 2),
    "B large":        (0.92, 3.1, 11), "B small":  (0.82, 0.3, 3),
}
def beaten_by(x, y):   # y is at least as good everywhere, and better somewhere
    return y[0] >= x[0] and y[1] <= x[1] and y[2] <= x[2] and y != x

for name, m in models.items():
    better = [n for n, other in models.items() if beaten_by(m, other)]
    print(f"{name:20s} pass {m[0]:.0%} cost {m[1]:.1f}c p95 {m[2]:2d}s ", "beaten by " + better[0] if better else "KEEP")
```

What remains is the **Pareto frontier**: each survivor is best for some trade between quality, cost and speed. Everything else can be forgotten. Then the target decides: the cheapest survivor that passes your quality bar.

## Read the averages apart

"90% pass" may be 98% on English and 60% on Portuguese. Break results down by language, length, customer type and difficulty. Models often have equal averages and quite different weak spots, and your most valuable customers may live in one of them.

## Total cost of running your own

People compare the GPU's hourly price with the API bill and stop there. Add these:

- **Idle time.** Traffic at night is a tenth of the day's, but the GPU costs the same.
- **Spare capacity**, so that one machine can fail and peaks fit.
- **People.** Drivers, serving software, upgrades, on-call. A quarter of an engineer can cost more than the model.
- **Falling behind.** Hosted models improve while you maintain yours.

Against that, count real benefits: fixed cost per month, no rate limits set by others, data that never leaves, versions that never change without you.

## Reading a licence and a contract

For **open weights**: commercial use, limits on company size or number of users, forbidden uses, whether outputs may train other models, whether you must name the model.

For **hosted models**: is your data used for training (on business plans normally not, but check), how long it is kept, who may look at it for abuse checks, in which region it is processed, what notice you get before a model is retired, and what happens when the service is down.

Put the answers into one page for each provider. Security reviews ask for precisely this, and it makes you look prepared.

## A migration that does not hurt

```flow
Run new model on the eval set -> Fix the prompt, remove old workarounds -> Shadow live traffic | compare, show nobody -> 5% of users -> Everyone -> Keep the old one ready for two weeks
```

Check the things that evaluation sets miss: token counts and therefore limits and cost, default settings that changed, parameters that were removed, tone and length, tool-calling habits, and how often it declines. Then update alert thresholds, because "normal" has moved.

```note pitfall Floating model aliases cause silent regressions without a deploy
Pointing production at a floating alias like `-latest` lets the provider swap weights, tokenizers, refusal boundaries, or formatting habits underneath live traffic with zero commits in your repository. Teams routinely wake up to a 15% drop in extraction accuracy, broken tool calls, or a 2× token bill while their own deploy log is completely empty. Always pin exact dated snapshots in configuration and promote new snapshots through your evaluation set like any other code release.
```

```quiz
Q: A new model tops a public leaderboard. What is your next step?
- Switch production to it
+ Run it on your own evaluation set
- Ignore it
> Public results suggest candidates. Your own cases show whether it is better at your job.

Q: Which situation most favours self-hosting?
- A prototype with ten users
+ Steady high volume with strict data location rules
- Traffic that spikes once a week
> Steady load keeps GPUs busy, and data rules may rule out hosted options. Spiky, low traffic leaves paid hardware idle.

Q: Model X scores 91% at 3 cents and 9 seconds. Model Y scores 92% at 2 cents and 7 seconds. When should you choose X?
- When quality matters most
+ On these three numbers, never
- When traffic is high
> Y is at least as good on every axis, so X is off the frontier. Only something not in the table, such as region or licence, could justify it.

Q: In a bake-off your current model wins easily. What might have made it unfair?
+ The prompt was tuned on the current model for months
- The cases were too hard
- The temperature was the same
> Give every candidate a plain prompt and an equal, limited tuning effort before comparing.
```
