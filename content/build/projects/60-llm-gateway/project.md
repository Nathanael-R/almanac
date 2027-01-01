---
title: An LLM gateway
level: Large
summary: Build the one door that all AI traffic of a company goes through. It switches to another provider when one is down, stops runaway costs before the invoice arrives, never pays twice for the same request, and runs as a real HTTP service.
teaches: Adapters, retries, circuit breakers, fallback, budgets, rate limits, idempotency, caching, streaming, logs, metrics, safe reloads
milestones: One door :: Any team can send a request with its own key, and gets an answer or a clear error | Stays up :: A provider goes down for five minutes and every request is still answered | Nobody spends it all :: A loop in one team's code costs that team its budget, and nobody else a cent | Fast and cheap :: Repeated questions are free, and long answers arrive word by word | Run it for real :: It speaks HTTP, reports its health, changes settings while running, and has survived a drill
run: python serve.py
brief: llm-gateway
---
```play Your whole gateway: send a request through every layer
pick need = fast:A simple question, smart:A hard question, long:A 60-page document :: What they ask
pick day = calm:Everything works, alpha:Provider Alpha is down, broke:The team has used its budget :: The day
look :: Follow the reply: which model answered, who failed first, and what it cost. Every line comes from a file you write.
===
import json, view, world
from gateway import Gateway
from keys import KeyStore
from prices import dollars
world.calm(); lines = []; ks = KeyStore(); key = ks.issue("search")
g = Gateway(json.dumps({"routes": {"smart": ["alpha-large", "beta-large"], "fast": ["alpha-small", "beta-small"]}, "budgets": {"search": 0 if day == "broke" else 100}}), ks, world.open_db(), world.clock, lambda: 0.5, lambda s: lines.append(json.loads(s)))
if day == "alpha": world.TROUBLE["alpha"] = 529
text = "Summarise this contract. " + "clause " * (25_000 if need == "long" else 400)
status, head, body = g.door({"authorization": f"Bearer {key}"}, {"model": "smart" if need == "long" else need, "messages": [{"role": "user", "content": text}], "max_tokens": 500})
l = lines[0]
view.figures([("Status", status, "good" if status == 200 else "bad"), ("Answered by", l["model"] or "nobody"), ("Failed first", ", ".join(l["failed"] or []) or "none"), ("Cost", dollars(0 if day == "broke" else 100_000_000 - g.ledger.left("search"))), ("Time", f"{l['ms']} ms")])
view.message("Reply", body.get("text") or body["error"]["message"], "good" if status == 200 else "bad")
```

## What you will build

Five teams in your company use language models. Each has its own provider key, its own code for errors, and its own surprise when the invoice comes. When a provider is down, five teams repair the same problem at the same time.

You build the one service that they all go through: an [[llm-gateway]]. A team sends its request to you, with a key from you. You choose the model, call the provider, try again if that makes sense, count the money, and send back the answer. At the end your gateway runs for one simulated hour while a disaster happens, and you see whether anybody noticed.

The two providers, Alpha and Beta, are make-believe, in `world.py`. They can be slow, overloaded or broken whenever you like. Their formats are the ones real providers use.

## Before you start

You should be comfortable with classes, functions that return functions, and exceptions. **ContextTrace** introduced retries, the circuit breaker, the token bucket and caching. Here you meet them again, in more detail, and connected with each other. Each one is explained again briefly.

## How the lessons connect

A request goes through many layers. You build them from the inside to the outside, in five stages:

1. **One door** (lessons 1 to 5): errors, the request, both providers, keys, and the front door.
2. **Stays up** (6 to 9): routes, retries, a circuit breaker, and switching to another model.
3. **Nobody spends it all** (10 to 14): prices, a budget, a limit per minute, and requests that count only once.
4. **Fast and cheap** (15 to 17): caching, and answers that arrive word by word.
5. **Run it for real** (18 to 23): logs, metrics, settings, HTTP, and a drill.

Each stage ends with an experiment in which everything built so far works together.

## Why this matters at work

As soon as a company has more than two or three AI features, it wants something like this. Often you notice it only by a setting such as `BASE_URL=https://llm.internal/...`. The team thinks it is talking to the provider, and in between the gateway checks, counts and redirects.

If your team uses such a gateway, ask four questions. Which model is behind a name? How long does it wait? Does it retry by itself? If so, switch off your own retries. And does it store our prompts?

## In production

Well-known gateways are LiteLLM, Portkey, Kong AI Gateway and Cloudflare AI Gateway. Many companies also build their own. Yours keeps its budgets in SQLite. With several servers you would use Redis for limits and PostgreSQL for the money.

What goes wrong most often:

- **Everybody retries.** The app, the gateway and the library each try three times. One failure becomes 27 requests.
- **The second provider was never tested.** On the day it is needed, the key has expired, or the prompt does not work with that model.
- **Budgets are checked too late.** If spending is added up only every few minutes, a loop can cost thousands before anyone stops it.

This version leaves out images and tools in messages, several servers that share their state, and a login for people. For each of these there is one file where it would belong.
