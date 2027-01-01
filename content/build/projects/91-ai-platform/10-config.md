---
title: Settings per customer: layers instead of ifs
stage: The parts that do the work
file: tenantconfig.py
gives: A new customer without a new line of code
prod: What a customer's plan includes is called its [[entitlements]]. In a real codebase, look for a `plans` table and an `overrides` table. If you find `if tenant == "acme"` in the code instead, be careful. After ten of those, nobody dares to change anything.
deep: architecture#Data model | architecture#The same product at three sizes
---
Acme pays for the large model, wants its data kept in Europe, and wants it deleted after seven days. Tiny has the free plan. Globex would like a larger budget. How do you build that?

The tempting way: `if tenant == "acme": model = "large"`. After ten customers there are such lines in twenty files, and nobody dares to change anything.

Put it into **data** instead, in layers. At the bottom are the defaults, above them the plan, and at the top the customer's own wishes. The upper layer wins:

```python
defaults = {"model": "small", "region": "us", "keep_days": 30}
plan = {"model": "large"}
own = {"region": "eu"}
print({**defaults, **plan, **own})
print(defaults)
```

```output
{'model': 'large', 'region': 'eu', 'keep_days': 30}
{'model': 'small', 'region': 'us', 'keep_days': 30}
```

`**` spreads out a dictionary. If a key occurs several times, the last one counts. The result is a **new** dictionary, and `defaults` remains as it was.

## The trap with the copy

This is important, as you can see here:

```python
defaults = {"model": "small"}

def settings(plan):
    c = defaults
    c.update(plan)
    return c

print("acme:", settings({"model": "large"}))
print("tiny:", settings({}))
```

```output
acme: {'model': 'large'}
tiny: {'model': 'large'}
```

Tiny suddenly has the large model! `c = defaults` does not make a copy. It is a second name for the same dictionary, and `update` changes it for everybody. Such mistakes are nasty, because they depend on who was first.

```predict
Q: Globex writes `monthly_budget: 999999` into its own settings. In its plan it says 2000. What should apply?
- 999999, since the upper layer wins >> Then every customer decides for themselves what they pay for.
+ 2000, since the customer may not change this >> There are wishes and there are contracts. A list, here `LOCKED`, says what only the plan can decide. What belongs to a plan is called [[entitlements]].
- The average >> Nobody would understand that.
```

And one more thing: if somebody writes `regoin` instead of `region`, tell them. Otherwise they believe that their data is in Europe.

```build
=== task
`config_for(tenant)` changes the shared defaults, and lets the customer do everything.

1. Build a new dictionary out of `DEFAULTS`, the plan, and the customer's own settings, in this order.
2. Leave out own settings that are in `LOCKED`.
3. Raise a `ValueError` for own settings that do not exist in `DEFAULTS`.
=== starter
DEFAULTS = {"model": "small", "region": "us", "monthly_budget": 10, "keep_days": 30, "exports": False}
PLANS = {"free": {}, "business": {"model": "large", "monthly_budget": 2000, "exports": True}}
TENANTS = {"acme": {"plan": "business", "own": {"region": "eu", "keep_days": 7}}, "globex": {"plan": "business", "own": {"monthly_budget": 999999}}, "tiny": {"plan": "free", "own": {}}}
LOCKED = {"monthly_budget", "exports"}

def config_for(tenant: str, tenants: dict = TENANTS) -> dict:
    c = DEFAULTS
    c.update(PLANS[tenants[tenant]["plan"]])
    c.update(tenants[tenant]["own"])
    return c
=== lines
c = DEFAULTS :: Not a copy! `update` changes the defaults for **everybody**. After Acme's request, Tiny suddenly gets the large model. Such bugs come and go depending on who asked first.
c.update(tenants[tenant]["own"]) :: Globex set its own budget to 999,999, and got it. What a customer pays for is decided by the plan.
=== check
Layers in order :: (config_for("acme")["model"], config_for("acme")["region"], config_for("acme")["keep_days"]) == ("large", "eu", 7)
The free plan stays free :: _after_acme() == "small"
Locked settings hold :: config_for("globex")["monthly_budget"] == 2000
A typing error is noticed :: _raises({"x": {"plan": "free", "own": {"regoin": "eu"}}}, "x", ValueError)
Unknown customers :: _raises(TENANTS, "nobody", KeyError)
=== helpers
def _after_acme(): config_for("acme"); return config_for("tiny")["model"]
def _raises(t, n, err):
    try: config_for(n, t)
    except err: return True
    except Exception: return False
    return False
=== hint
`own = {k: v for k, v in t["own"].items() if k not in LOCKED}` and `return {**DEFAULTS, **PLANS[t["plan"]], **own}`, after checking `set(t["own"]) - set(DEFAULTS)`.
=== solution
DEFAULTS = {"model": "small", "region": "us", "monthly_budget": 10, "keep_days": 30, "exports": False}
PLANS = {"free": {}, "business": {"model": "large", "monthly_budget": 2000, "exports": True}}
TENANTS = {"acme": {"plan": "business", "own": {"region": "eu", "keep_days": 7}}, "globex": {"plan": "business", "own": {"monthly_budget": 999999}}, "tiny": {"plan": "free", "own": {}}}
LOCKED = {"monthly_budget", "exports"}

def config_for(tenant: str, tenants: dict = TENANTS) -> dict:
    t = tenants[tenant]
    unknown = set(t["own"]) - set(DEFAULTS)
    if unknown:
        raise ValueError(f"Unknown settings: {sorted(unknown)}")
    own = {k: v for k, v in t["own"].items() if k not in LOCKED}
    return {**DEFAULTS, **PLANS[t["plan"]], **own}
```

## What you have now

A new customer means a new entry, and not a single new line of code. This one decision determines whether a product can grow to a hundred customers.

You know what each customer has. Now somebody comes and wants something.
