---
title: Hand over without "please repeat everything"
stage: Hands that cannot slip
file: handover.py
gives: The moment to stop, and a summary a colleague can act on
prod: People don't mind being passed to a colleague if it happens quickly. They do mind explaining everything again. Many teams measure how long the colleague needs to get going after a handover.
deep: ai-ux
---
"I want to talk to a human." For a customer, there are few things more annoying than getting the bot again after this sentence. The same goes for messages about lawyers or the police. An agent should not even try to answer these.

You could ask the model whether a person is needed. But a short list of words is faster, costs nothing, and never feels like giving it one more try.

## Whole words

```python
import re

for text in ["Can I talk to a human?", "I ordered a personal organiser"]:
    print(bool(re.search(r"person|human", text)), bool(re.search(r"\b(person|human)\b", text)), "|", text)
```

```output
True True | Can I talk to a human?
True False | I ordered a personal organiser
```

`\b` stands for the edge of a word. Without it, "personal" would also count.

## What the colleague needs

People do not mind being passed on, if it is quick. They do mind telling everything again. So the [[handover]] is a small document:

- **wants**: the first message, usually the actual wish.
- **last**: the latest message, and so the mood.
- **tried**: what the agent has already done, with the result.
- **why**: the reason why it has landed here.

The results of the tools look different each time. A chain of `or` takes the first one that exists:

```python
for got in [{"verdict": "ask", "why": "above 100 €"}, {"error": "no order 7"}, {"paid": 3900}, {"orders": []}]:
    print(got.get("why") or got.get("error") or ("paid" if "paid" in got else "ok"))
```

```output
above 100 €
no order 7
paid
ok
```

```predict
Q: In the summary, it says "refund(order=1077): ok", although the rules said "ask". What does the colleague do?
- They look into it more closely >> Why should they? It says "ok".
+ They tell the customer that the money is on its way >> And the desk has made a false promise, this time by a person. A summary must say what really happened.
- They pay again >> That is possible too, and no better.
```

```build
=== task
1. `needs_person` must also return a reason if somebody asks for a person: `"asked for a person"`.
2. In `summary`, the outcome is always "ok". Take what really came back: `why`, otherwise `error`, otherwise `paid` or `ok`.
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

## What you have now

An agent that knows when to stop, and says goodbye properly. Many teams measure how long a colleague needs after a handover before they can get going. That is a good number to improve.

The first stage is complete: whatever somebody writes, no rule can be broken. Now the desk opens.
