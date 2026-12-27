---
title: Hand over without "please repeat everything"
stage: Hands that cannot slip
file: handover.py
gives: The moment to stop, and a summary a colleague can act on
prod: People don't mind being passed to a colleague if it happens quickly. They do mind explaining everything again. Many teams measure how long the colleague needs to get going after a handover.
deep: ai-ux
---
Some messages should never be answered by an agent: somebody asks for a person, mentions a lawyer, or is in danger. Do not leave that to the model. A short list of words costs nothing and is never in the mood to try once more.

The [[handover]] itself is a small document: what they want, what was already tried, and why it landed here.

```build
=== task
`needs_person(text)` returns the reason, or `""`. `summary(customer, messages, why)` returns `customer`, `why`, `wants` (the first message), `last` (the latest one) and `tried`, one short text per tool call such as `refund(order=1077, reason=broken): above 100 €`.
=== starter
import json
import re

PERSON = re.compile(r"\b(human|person|agent|colleague|manager|someone real)\b", re.I)
LEGAL = re.compile(r"\b(lawyer|solicitor|court|sue|police)\b", re.I)

def needs_person(text: str) -> str:
    if LEGAL.search(text):
        return "legal"
    if PERSON.search(text):
        return ""
    return ""

def summary(customer: str, messages: list[dict], why: str) -> dict:
    said = [m["content"] for m in messages if m["role"] == "user"]
    tried = []
    for m in messages:
        if m["role"] == "tool":
            got = json.loads(m["content"])
            args = ", ".join(f"{k}={v}" for k, v in m["args"].items())
            outcome = "ok"
            tried.append(f"{m['name']}({args}): {outcome}")
    return {"customer": customer, "why": why, "wants": said[0], "last": said[-1], "tried": tried}
=== lines
return "" :: The customer asks for a person and gets the bot again. Return the reason.
"ok" :: "Tried: refund, ok" would be a lie. Put in what really came back.
=== check
Asks for a person :: needs_person("Can I talk to a human please?") == "asked for a person"
A legal threat :: needs_person("You will hear from my lawyer") == "legal"
An ordinary message :: needs_person("My lamp is broken") == ""
Parts of words do not count :: needs_person("I ordered a personal organiser") == ""
Knows the wish :: summary("ben", MS, "x")["wants"] == "I want my 900 € back" and summary("ben", MS, "x")["last"] == "Hello?"
Shows what was tried :: summary("ben", MS, "x")["tried"] == ["refund(order=1077, reason=broken): above 100 €"] :: use `got.get("why")`
=== helpers
MS = [{"role": "user", "content": "I want my 900 € back"}, {"role": "tool", "name": "refund", "args": {"order": 1077, "reason": "broken"}, "content": '{"verdict": "ask", "why": "above 100 €"}'}, {"role": "assistant", "content": "…"}, {"role": "user", "content": "Hello?"}]
=== hint
Return the reason that stands beside the pattern, and take `why` or `error` from the tool result.
=== solution
import json
import re

PERSON = re.compile(r"\b(human|person|agent|colleague|manager|someone real)\b", re.I)
LEGAL = re.compile(r"\b(lawyer|solicitor|court|sue|police)\b", re.I)

def needs_person(text: str) -> str:
    if LEGAL.search(text):
        return "legal"
    if PERSON.search(text):
        return "asked for a person"
    return ""

def summary(customer: str, messages: list[dict], why: str) -> dict:
    said = [m["content"] for m in messages if m["role"] == "user"]
    tried = []
    for m in messages:
        if m["role"] == "tool":
            got = json.loads(m["content"])
            args = ", ".join(f"{k}={v}" for k, v in m["args"].items())
            outcome = got.get("why") or got.get("error") or ("paid" if "paid" in got else "ok")
            tried.append(f"{m['name']}({args}): {outcome}")
    return {"customer": customer, "why": why, "wants": said[0], "last": said[-1], "tried": tried}
```
