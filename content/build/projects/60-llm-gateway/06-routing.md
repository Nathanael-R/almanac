---
title: Names that stay, models that change
stage: Stays up
file: routing.py
gives: Teams ask for "smart", and you decide what that means today
prod: Models are retired every few months. With names like `smart` in 40 services and one table here, a retirement is a change of one line. Teams that need a fixed model for their tests should still be able to ask for it by its exact name.
deep: choosing-a-model#More than one model | cost-and-latency#Routing
---
If teams write `alpha-large` in their code, then on the day Alpha retires it you have to find and change every service. So they ask for a **purpose**: `smart` or `fast`. A table turns that into a list of real models, best first. This is [[model-routing]] in its simplest form.

The list also is the plan for a bad day: the second entry is who answers when the first cannot. But not every model can take every request. The small one from Beta reads only 32,000 tokens.

```build
=== task
`candidates` returns the names of the real models that may serve this request, in order. An exact model name is allowed and means only that model. Leave out models whose `context` is smaller than the size of the request plus `max_tokens`. Nothing in the table → 404 `unknown_model`. Nothing big enough → 400 `too_long`, with the limit in the message.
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

```work Data team
"Since Tuesday our nightly summaries read differently. We changed nothing!"
- "Models are random, that happens." >> Then you will never find it, and they will stop trusting you.
+ "On Tuesday I moved `smart` to a new model. Your replies carry the model's name, so you can see the switch. Pin the exact name while we compare." >> The purpose name moved underneath them. That is the price of this design, so every move must be announced.
```
