---
title: Was it worth it?
stage: The parts that do the work
file: verdict.py
gives: A decision with numbers instead of pride
prod: Never evaluate a fine-tuned model on your target task alone. Always measure [[regression|regressions]] on general tasks too. A model tuned heavily on terse support tickets can lose its ability to follow nuanced instructions elsewhere, a failure mode known as [[catastrophic-forgetting]].
deep: fine-tuning#What gets worse | fine-tuning#Should you?
---
After weeks of curating datasets, running training jobs, and tweaking hyperparameters, every team feels the pull to declare victory and ship their shiny fine-tuned model, even if it only beat a well-written prompt by a single noisy percentage point. Writing the ship criteria into code *before* training begins takes pride out of the decision.

A real verdict checks three hurdles in order against your best prompted baseline: did task accuracy improve by at least `need` (say 3 points), did general capability drop by no more than `allowed` (catching forgetting early), and do the monthly serving savings actually pay back the upfront `training_cost` within twelve months? Only when all three clear is a custom model worth maintaining.

```build
=== task
Return `"ship"`, `"no gain"`, `"forgot too much"` or `"too expensive"`. Compare with the best **prompt**, not with the raw model. In this order: gain on the task below `need`; loss on general tasks above `allowed`; more than 12 months until the saving has paid for the training.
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

```work Marta, finance
"Let's fine-tune a model on our price list, so that it knows our prices."
- "Good idea, I'll prepare the data." >> Next month the prices change, and the model still says the old ones, with full confidence.
+ "Prices change, so the model should look them up. Tuning is for *how* it answers." >> [[rag]] for facts, tuning for behaviour. This one sentence saves many projects.
- "Models can't learn numbers." >> They can, unreliably. The real problem is that they cannot **unlearn** them.
```
