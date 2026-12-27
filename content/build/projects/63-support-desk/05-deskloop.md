---
title: One turn of the conversation
stage: Hands that cannot slip
file: deskloop.py
gives: From one customer message to one answer, with as many tool calls as needed
prod: This is the same loop as in any other agent. The difference is what happens when it runs out of steps: a support agent should pass the customer to a person, not show an error.
deep: agent-loop#Build the loop once | agent-loop#Limits every loop needs
---
You know the loop from the coding agent. Here it runs once **per message**, and the history stays. So the agent remembers in the third message what was said in the first.

A customer is waiting while it runs. So the limit is small, and when it is reached, a colleague takes over. That is [[graceful-degradation]].

```build
=== task
`turn(messages, text, belt, model, limit=6)` adds the customer's message, runs tool calls until the model answers with text, records everything in `messages`, and returns the text. Tool messages have `role`, `name`, `args` and `content` (the result as JSON). At the limit, set `belt.handed` and return `STUCK`.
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
