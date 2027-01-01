---
title: The verdict: was it worth it?
stage: The parts that do the work
file: verdict.py
gives: A decision with numbers instead of pride
prod: Test the tuned model on general tasks too, and look for [[regression|regressions]]. If you train it hard on short support replies, it can get worse at following ordinary instructions. That's called [[catastrophic-forgetting]].
deep: fine-tuning#What gets worse | fine-tuning#Should you?
---
Three weeks of collecting data, five attempts at training, long evenings. In the end, the new model is one percentage point better than the prompt. Everybody in the room wants to celebrate and release it.

This is why the rules are written down **before** the training starts. Then a function decides, and not your pride.

## Compared with what?

Not with the raw model. With your **best prompt**. That is what you would use otherwise.

## Three hurdles

1. **Did it get clearly better?** At least 3 percentage points. One can be luck.
2. **Has it forgotten something?** Models that are trained hard on one task get worse at others. This is called [[catastrophic-forgetting]]. So also test some general tasks.
3. **Does it pay off?** The training costs something once, and then you save a little each month. After how many months is it paid back?

```python
training_cost = 2000
for before, after in [(1000, 300), (1000, 990), (1000, 1500)]:
    saving = before - after
    print(before, "->", after, "|", f"{training_cost / saving:.0f} months" if saving > 0 else "never")
```

```output
1000 -> 300 | 3 months
1000 -> 990 | 200 months
1000 -> 1500 | never
```

Everything above 12 months is too long here. By then there will be a better base model, and you begin again.

You can test the three hurdles one after the other, from the top. Whichever is not cleared first is the reason:

```python
from verdict import tuning_verdict

prompt = {"task": 0.85, "general": 0.81, "monthly": 1000}
for tuned in [{"task": .92, "general": .80, "monthly": 300}, {"task": .86, "general": .81, "monthly": 300}, {"task": .95, "general": .70, "monthly": 300}]:
    print(tuned, "->", tuning_verdict(prompt, tuned, 2000))
```

```output
{'task': 0.92, 'general': 0.8, 'monthly': 300} -> ship
{'task': 0.86, 'general': 0.81, 'monthly': 300} -> no gain
{'task': 0.95, 'general': 0.7, 'monthly': 300} -> forgot too much
```

The third has the best result of all on the task, and still fails.

```predict
Q: The new model is better, forgets nothing, and costs a little **more** per month than the prompt. What does your function say?
- "ship", since it is better >> The third hurdle asks whether it is paid back.
+ "too expensive", since it never pays for itself >> Whether you want to pay for quality is a different question. Then you would change the rule, but before the training, and not afterwards.
- It crashes, because of a division by a negative number >> The number would simply be negative. That is why `saving <= 0` has to be checked first.
```

```build
=== task
`tuning_verdict` celebrates every tiny gain. Check in this order:

1. `"no gain"`, if the task improved by less than `need`.
2. `"forgot too much"`, if the general tasks fell by more than `allowed`.
3. `"too expensive"`, if nothing is saved per month, or if it takes more than 12 months to pay back `training_cost`.
4. Otherwise `"ship"`.
=== starter
def tuning_verdict(prompted: dict, tuned: dict, training_cost: float, need: float = 0.03, allowed: float = 0.02) -> str:
    return "ship" if tuned["task"] > prompted["task"] else "no gain"
=== lines
tuned["task"] > prompted["task"] :: One point better counts as a win. That may be luck, and you take on a model of your own: hosting, updates, a new round whenever the base model is replaced.
=== check
Clearly better ships :: tuning_verdict(_P, {"task": .92, "general": .80, "monthly": 300}, 2000) == "ship"
A tiny gain does not :: tuning_verdict(_P, {"task": .86, "general": .81, "monthly": 300}, 2000) == "no gain"
It must not forget :: tuning_verdict(_P, {"task": .95, "general": .70, "monthly": 300}, 2000) == "forgot too much"
It must pay :: tuning_verdict(_P, {"task": .92, "general": .81, "monthly": 990}, 2000) == "too expensive"
Dearer every month :: tuning_verdict(_P, {"task": .92, "general": .81, "monthly": 1500}, 2000) == "too expensive"
=== helpers
_P = {"task": .85, "general": .81, "monthly": 1000}
=== hint
`saving = prompted["monthly"] - tuned["monthly"]`. Too expensive if `saving <= 0 or training_cost / saving > 12`.
=== solution
def tuning_verdict(prompted: dict, tuned: dict, training_cost: float, need: float = 0.03, allowed: float = 0.02) -> str:
    if tuned["task"] - prompted["task"] < need:
        return "no gain"
    if prompted["general"] - tuned["general"] > allowed:
        return "forgot too much"
    saving = prompted["monthly"] - tuned["monthly"]
    if saving <= 0 or training_cost / saving > 12:
        return "too expensive"
    return "ship"
```

## What you have now

A verdict that was fixed before anybody was in love with the result. In many projects it says "no gain", and that is a good result too: you keep your prompt, and save yourself a model that would have to be looked after for years.

All parts are there. In the second stage, a repeatable procedure is made from them.

```work Marta, finance
"Let's fine-tune a model on our price list, so that it knows our prices."
- "Good idea, I'll prepare the data." >> Next month the prices change, and the model still says the old ones, with full confidence.
+ "Prices change, so the model should look them up. Tuning is for *how* it answers." >> [[rag]] for facts, tuning for behaviour. This one sentence saves many projects.
- "Models can't learn numbers." >> They can, unreliably. The real problem is that they cannot **unlearn** them.
```
