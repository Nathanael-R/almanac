---
title: An LLM gateway
level: Large
summary: The one service every team's AI traffic goes through. It keeps answering when a provider is down, stops a runaway loop before the invoice does, and can explain any request afterwards. You build all of it, as one codebase that really runs.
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

## Where you meet it

- **In companies with more than a few AI features**: LiteLLM, Portkey, Kong, Cloudflare AI Gateway or something home-made.
- **As `BASE_URL=https://llm.internal/...`** in a service's settings. The service thinks it talks to a provider. It talks to the gateway.

## If you join a team that uses it

Your request passes through it, so learn what it does to your request: which model you *really* get, how long it waits, whether it retries (then your code must not), and whether it stores prompts. When everything is slow at once, look here first. A gateway is also a **single point of failure**.

## What this one leaves out

Tool calls and images in the adapters, a database that several servers share, sign-in through the company's identity system, and a screen for the people who pay. Each has its place: `adapters.py`, `ledger.py` and `buckets.py`, `keys.py`, and a small page that reads the log lines.
