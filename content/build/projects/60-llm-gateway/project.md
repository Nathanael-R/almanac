---
title: An LLM gateway
level: Large
summary: Build the central doorway every team's AI traffic flows through: it fails over cleanly when a provider goes down, caps runaway spend before the invoice arrives, caches repeat work, and logs every request in a running HTTP service.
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

## Where you see this in real products

Once a company grows past two or three AI features, letting every microservice hold its own provider API keys turns into an operational headache. That is why an LLM gateway appears right in the middle of the stack:

- **Shared infrastructure across teams.** Products like LiteLLM, Portkey, Kong, and Cloudflare AI Gateway (alongside countless in-house equivalents) give engineering organizations one place to manage model routing, failovers, spend caps, audit logs, and prompt caching.
- **Drop-in configuration.** You will often spot a gateway as a single environment variable like `BASE_URL=https://llm.internal/...`. Each product service believes it is calling OpenAI or Anthropic directly, while the gateway enforces quotas, masks keys, and routes around outages.

## What to look for on an engineering team

Because every AI call in your app passes through the gateway, learn its exact behavior before shipping: *which underlying model does an alias actually map to, what timeout does it enforce, does it retry failed calls automatically* (if so, turn off client-side retries or you will amplify outages), *and does it log raw prompts?* And whenever multiple AI features slow down at the same time, check the gateway first. Centralizing traffic gives you control, but it also creates a **single point of failure**.

## Production stack, trade-offs, and what blows up

The pure-Python HTTP gateway you build here uses local SQLite for budgets and limits; in production, teams run **LiteLLM**, **Portkey**, **Bifrost**, **Kong AI Gateway**, or a custom **Envoy**/**Go**/**Rust** proxy backed by **Redis** for sub-millisecond rate limits and **ClickHouse** or **Postgres** for usage ledgers. Managed gateways ship fast with provider adapters and dashboards ready on day one, while self-hosted proxies avoid adding an external hop to your latency budget and keep sensitive prompts strictly inside your own network.

- **Stacked client and gateway retries:** When both the calling SDK and the gateway retry on 429/529 errors without jitter or circuit breakers, a brief provider hiccup snowballs into a self-inflicted retry storm that multiplies load tenfold.
- **Cross-provider failover with mismatched prompts:** Silently failing over from Claude to GPT mid-conversation without translating tool schemas or system-prompt nuances breaks JSON parsers and busts prompt caching on both sides.
- **Eventual-consistency budget enforcement:** Syncing spend ledgers asynchronously every few minutes lets a runaway worker rack up thousands of dollars before the quota lock trips.

## What this version leaves out

To keep the codebase approachable, we leave out multimodal/tool-call payload translation, multi-node shared storage, corporate SSO, and a billing dashboard, each of which slots cleanly into `adapters.py`, `ledger.py` and `buckets.py`, `keys.py`, and a lightweight UI over the structured logs.
