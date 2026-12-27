---
title: The same product, set differently
stage: The parts that do the work
file: tenantconfig.py
gives: A new customer without a new line of code
prod: What a customer's plan includes is called its [[entitlements]]. In a real codebase, look for a `plans` table and an `overrides` table. If you find `if tenant == "acme"` in the code instead, be careful. After ten of those, nobody dares to change anything.
deep: architecture#Data model | architecture#The same product at three sizes
---
Acme pays for the large model and wants data kept in Europe. Tiny is on the free plan. Put this in **data**, in layers: defaults, then the plan, then the customer's own wishes. The later layer wins. But some limits may not be raised by the customer.

```build
=== task
Merge `DEFAULTS`, `PLANS[plan]` and the customer's `own` settings, in this order. Ignore own settings for keys in `LOCKED`, and raise `ValueError` for a key that does not exist in `DEFAULTS`. Unknown customers raise `KeyError`. The shared dictionaries must never change.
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
