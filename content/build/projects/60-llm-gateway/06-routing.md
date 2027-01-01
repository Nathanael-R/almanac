---
title: Model routing: names that stay, models that change
stage: Stays up
file: routing.py
gives: Teams ask for "smart", and you decide what that means today
prod: Models get retired every few months. If 40 services ask for `smart` and one table says what that means, you change one line. Let teams ask for an exact model as well, because some need it to stay the same for their tests.
deep: choosing-a-model#More than one model | cost-and-latency#Routing
---
Forty services in your company have written `alpha-large` in their code. Now Alpha announces that this model will be switched off in two months. Somebody has to find and change all forty.

So let the teams ask for a **purpose** instead: `smart`, or `fast`. A table says which real models that means today, best first. If something changes, you change one line. This is [[model-routing]] in its simplest form.

## The table is also the plan for a bad day

The second entry is the one that answers if the first cannot:

```python
routes = {"smart": ["alpha-large", "beta-large"], "fast": ["alpha-small", "beta-small"]}
for name in ["smart", "beta-small", "smrt"]:
    known = {"alpha-large", "alpha-small", "beta-large", "beta-small"}
    print(name, "->", routes.get(name) or ([name] if name in known else []))
```

```output
smart -> ['alpha-large', 'beta-large']
beta-small -> ['beta-small']
smrt -> []
```

An exact name is allowed too, and then means only this model. Some teams need that, so that their tests stay comparable. A name that nobody knows gives an empty list, and has to be refused.

## Not every model fits

Each model reads only a certain number of tokens, its [[context-window]]. The **answer** needs room in it as well. So compare it with the sum of both:

```python
from world import MODELS

question, answer = 31_000, 4_000
for name in ["alpha-small", "beta-small"]:
    room = MODELS[name]["context"]
    print(name, room, "| question fits:", room >= question, "| with answer:", room >= question + answer)
```

```output
alpha-small 100000 | question fits: True | with answer: True
beta-small 32000 | question fits: True | with answer: False
```

```predict
Q: Somebody asks for `fsat`, a typing mistake. The gateway uses the best model for unknown names, "to be helpful". What happens?
- The team notices the mistake >> How? Everything works.
+ It works, and costs forty times as much >> The large model is that much more expensive than the small one. Nobody finds out until the invoice. A clear 404 would have cost a minute.
- The request fails >> That would be better, but it does not.
```

```build
=== task
`candidates(req, routes)` returns the names of the real models for this request, in order:

1. A purpose gives its list, and an exact name gives only itself. Otherwise raise 404 `unknown_model`.
2. Keep only models with room for `size(req) + req.max_tokens`.
3. If none is left, raise 400 `too_long`, with the largest limit in the message.
=== starter
from errors import GatewayError
from messages import Request, size
from world import MODELS

def candidates(req: Request, routes: dict[str, list[str]]) -> list[str]:
    names = routes.get(req.model, routes["smart"])
    return [n for n in names if MODELS[n]["context"] > size(req)]
=== lines
routes["smart"] :: An unknown name falls back to the most expensive model. A typing error in `fast` now costs forty times as much, and nobody is told.
MODELS[n]["context"] > size(req) :: The answer has to fit in the [[context-window]] as well. And if the list ends up empty, say so here, where you still know why.
=== check
A purpose becomes real models :: candidates(_r("smart"), _R) == ["alpha-large", "beta-large"]
An exact name is allowed :: candidates(_r("beta-small"), _R) == ["beta-small"]
Unknown names are refused :: _no("smrt") == (404, "unknown_model")
Too small models are left out :: candidates(_r("fast", 40_000), _R) == ["alpha-small"]
The answer needs room too :: candidates(_r("fast", 31_000, 4000), _R) == ["alpha-small"]
Too long for all :: _no("fast", 150_000) == (400, "too_long")
The message names the limit :: "100000" in _msg("fast", 150_000).replace(",", "")
=== helpers
_R = {"smart": ["alpha-large", "beta-large"], "fast": ["alpha-small", "beta-small"]}
def _r(model, tokens=10, most=100): return Request("t", model, ({"role": "user", "content": "x" * (tokens * 4)},), max_tokens=most)
def _err(model, tokens=10):
    try: return candidates(_r(model, tokens), _R)
    except GatewayError as e: return e
def _no(*a): e = _err(*a); return (e.status, e.code) if isinstance(e, GatewayError) else e
def _msg(*a): return getattr(_err(*a), "message", "")
=== hint
`names = routes.get(req.model) or ([req.model] if req.model in MODELS else [])`. Compute `need = size(req) + req.max_tokens` once.
=== solution
from errors import GatewayError
from messages import Request, size
from world import MODELS

def candidates(req: Request, routes: dict[str, list[str]]) -> list[str]:
    names = routes.get(req.model) or ([req.model] if req.model in MODELS else [])
    if not names:
        raise GatewayError(404, "unknown_model", f"no model called {req.model}, try one of: {', '.join(sorted(routes))}")
    need = size(req) + req.max_tokens
    fits = [n for n in names if MODELS[n]["context"] >= need]
    if not fits:
        most = max(MODELS[n]["context"] for n in names)
        raise GatewayError(400, "too_long", f"{need} tokens with the answer, {req.model} takes {most}")
    return fits
```

## What you have now

Names that stay, although the models behind them change. That has a price: a team may suddenly get answers from another model without having changed anything. So announce every change, and send the name of the real model with each answer. You have done the second part already.

You have a list of models. Before moving to the second one, it is worth trying the first one again.

```work Data team
"Since Tuesday our nightly summaries read differently. We changed nothing!"
- "Models are random, that happens." >> Then you will never find it, and they will stop trusting you.
+ "On Tuesday I moved `smart` to a new model. Your replies carry the model's name, so you can see the switch. Pin the exact name while we compare." >> The purpose name moved underneath them. That is the price of this design, so every move must be announced.
```
