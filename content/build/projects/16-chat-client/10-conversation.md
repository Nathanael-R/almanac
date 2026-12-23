---
title: The model forgets everything
stage: The parts that do the work
file: conversation.py
gives: A conversation that the model can follow
prod: This is why long chats get slower and dearer with every turn: all of it is sent and read again. Some providers can store the history for you, but it is still read and billed as input.
deep: model-apis#The shape of a request | model-apis#What the server actually keeps
---
A model API is [[stateless]]. It remembers nothing between two calls. What feels like memory is your program sending the whole conversation again, every time.

```build
=== task
`send` adds the user's message, asks the model with the **full** history, stores the reply, and returns it. If the call fails, the history must be exactly as before.
=== starter
class Chat:
    def __init__(self, system: str, ask):
        self.system, self.ask, self.messages = system, ask, []

    def send(self, text: str) -> str:
        reply = self.ask([{"role": "user", "content": text}])
        return reply
=== lines
self.system :: The [[system-prompt|system prompt]] holds your rules, and is sent separately from the conversation. It is not a safe place for secrets: people do get models to repeat it.
self.ask([ :: Only the newest message goes out. The model will not know what "it" refers to. Build `self.messages + [new]` and send that.
return reply :: Store both sides, in order: user, assistant, user, assistant. Most APIs reject a history that ends in the wrong role. That is why a failed call must not leave a lonely user message behind.
=== check
Sends the history :: _sizes() == [1, 3, 5]
Remembers a name :: _name() == "Your name is Ada."
A failed call leaves no trace :: _after_fail() == [] :: Ask first, and change `self.messages` only after the reply has arrived.
=== helpers
from fake_api import answer
def _sizes():
    seen = []
    c = Chat("", lambda m: seen.append(len(m)) or "ok")
    for t in "abc": c.send(t)
    return seen
def _name():
    c = Chat("", answer); c.send("My name is Ada"); return c.send("What is my name?")
def _after_fail():
    def boom(m): raise RuntimeError("down")
    c = Chat("", boom)
    try: c.send("hi")
    except RuntimeError: pass
    return c.messages
=== hint
`history = self.messages + [{"role": "user", "content": text}]`, then ask, then `self.messages = history + [{"role": "assistant", "content": reply}]`.
=== solution
class Chat:
    def __init__(self, system: str, ask):
        self.system, self.ask, self.messages = system, ask, []

    def send(self, text: str) -> str:
        history = self.messages + [{"role": "user", "content": text}]
        reply = self.ask(history)
        self.messages = history + [{"role": "assistant", "content": reply}]
        return reply
```

```work Sade, product
"Users say it forgets what they told it yesterday. Isn't it [[stateless|the same AI]]?"
- "The model will learn it over time." >> It will not. Models do not change from being used.
+ "Every conversation starts empty. If we want yesterday, we must store it and send it along." >> That is a feature with a design: what to keep, for how long, and how the person can delete it. There is a project about it further on.
- "They should use the same browser tab." >> True today, and a sign that something is missing.
```
