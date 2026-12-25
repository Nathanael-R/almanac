---
title: The model forgets everything
stage: The parts that do the work
file: conversation.py
gives: A conversation that the model can follow
prod: Resending the full history on every turn is why long chats grow slower and pricier as they go. Even when a provider offers a server-side thread or conversation ID, those earlier messages are still read and billed as input tokens.
deep: model-apis#The shape of a request | model-apis#What the server actually keeps
---
When you chat with an assistant and say "make that shorter", it feels like the model is sitting there remembering what you talked about two minutes ago. In reality, a model API is completely [[stateless]]: the moment a reply finishes, the server forgets you ever called. Every single request starts from a blank slate.

What creates the illusion of memory is your own code keeping a running list of every `user` and `assistant` message and shipping the entire transcript back on every turn. That also means order and failure handling are your job: if an API call crashes halfway through, you must leave the history untouched rather than stranding an unanswered user message at the end.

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
