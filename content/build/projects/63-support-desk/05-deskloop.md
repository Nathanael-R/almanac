---
title: The agent loop: one turn of the conversation
stage: Hands that cannot slip
file: deskloop.py
gives: From one customer message to one answer, with as many tool calls as needed
prod: This is the same loop as in any other agent. The difference is what happens when it runs out of steps: a support agent should pass the customer to a person, not show an error.
deep: agent-loop#Build the loop once | agent-loop#Limits every loop needs
---
You may know the loop from the coding agent. The model either asks for a tool or gives an answer. If it asks for a tool, you run it, tell the model the result, and ask again:

```python
from shopdata import clerk

messages = [{"role": "user", "content": "My lamp arrived broken"}]
print(clerk(messages))
messages.append({"role": "tool", "name": "find_orders", "args": {},
                 "content": '{"orders": [{"id": 1042, "item": "lamp", "status": "delivered"}]}'})
print(clerk(messages))
```

```output
{'tool': 'find_orders', 'args': {'words': 'My lamp arrived broken'}}
{'tool': 'refund', 'args': {'order': 1042, 'reason': 'broken'}}
```

`clerk` stands in for a language model. It gets the complete list of messages each time, because it remembers nothing itself. First it wants to look for the order. When it sees the result, it wants to pay.

## What is different here

The loop runs once for **each message of the customer**, and the list stays. So in the third message, the agent still knows what was said in the first.

And somebody is waiting. If the agent goes round in circles, an error page would be the worst thing you could show. So there is a limit, and when it is reached, a colleague takes over. This is called [[graceful-degradation]]: worse than normal, but still useful.

```predict
Q: At the limit, the program writes to the customer: "A colleague will write to you today." What else has to happen?
- Nothing, the customer has been informed >> Informed about something that nobody is going to do.
+ The colleague has to find out about it >> Otherwise it is a false promise. So the case is marked with a reason.
- The loop has to start again >> It would probably go round in the same circle.
```

## The result, word for word

The model decides on the basis of what it sees. So it must get the real result, as JSON:

```python
import json

print(json.dumps({"verdict": "deny", "why": "it was already refunded"}))
```

```output
{"verdict": "deny", "why": "it was already refunded"}
```

If it reads only "done", it makes up the rest.

```build
=== task
1. In the message with the role `tool`, `content` must be the real result as JSON.
2. After the loop, note a reason in `belt.handed`, before the customer is told that a colleague will take over.
=== starter
import json

STUCK = "I want to get this right, so a colleague will take over and write to you today."

def turn(messages: list[dict], text: str, belt, model, limit: int = 6) -> str:
    messages.append({"role": "user", "content": text})
    for _ in range(limit):
        reply = model(messages)
        if "tool" not in reply:
            messages.append({"role": "assistant", "content": reply["text"]})
            return reply["text"]
        result = belt.call(reply["tool"], reply["args"])
        messages.append({"role": "tool", "name": reply["tool"], "args": reply["args"], "content": "done"})
    pass
    messages.append({"role": "assistant", "content": STUCK})
    return STUCK
=== lines
"content": "done"}) :: The model never sees the result, so it guesses. Give it the real answer, as JSON.
pass :: The customer reads "a colleague will write to you", and no colleague knows about it. Leave a note that the case must be handed over.
=== check
Refunds in one message :: "39 €" in _t("My lamp arrived broken")[0] :: `json.dumps(result)`
Remembers earlier messages :: "9 €" in _two()
Stops in time :: _t("lamp?", confused)[0] == STUCK
And tells a person :: _t("lamp?", confused)[1].handed != "" :: `belt.handed = …`
Records the tools :: [m["role"] for m in _t("My lamp arrived broken")[2]] == ["user", "tool", "tool", "assistant"]
=== helpers
from shopdata import open_shop, Bank, TODAY, clerk, confused
from toolbelt import Toolbelt
def _t(text, model=clerk, who="ada"):
    b, ms = Toolbelt(open_shop(), Bank(), who, TODAY), []
    return turn(ms, text, b, model), b, ms
def _two():
    b, ms = Toolbelt(open_shop(), Bank(), "ben", TODAY), []
    turn(ms, "The cable is broken", b, clerk); return turn(ms, "1080", b, clerk)
=== hint
`json.dumps(result)` for the content, and after the loop `belt.handed = "…"`.
=== solution
import json

STUCK = "I want to get this right, so a colleague will take over and write to you today."

def turn(messages: list[dict], text: str, belt, model, limit: int = 6) -> str:
    messages.append({"role": "user", "content": text})
    for _ in range(limit):
        reply = model(messages)
        if "tool" not in reply:
            messages.append({"role": "assistant", "content": reply["text"]})
            return reply["text"]
        result = belt.call(reply["tool"], reply["args"])
        messages.append({"role": "tool", "name": reply["tool"], "args": reply["args"], "content": json.dumps(result)})
    belt.handed = "the agent used too many steps"
    messages.append({"role": "assistant", "content": STUCK})
    return STUCK
```

## What you have now

A conversation with a memory, with tools, and with an end. You record every call in `messages`. You will need that twice: for the colleague, and for the search for mistakes.

But there is one thing that the tools cannot prevent: what the model **says**.
