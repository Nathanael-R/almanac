---
title: Send the whole conversation every time
stage: The parts that do the work
file: conversation.py
gives: A conversation that the model can follow
prod: Every turn sends the whole conversation again, which is why long chats get slower and more expensive. Some providers let you send a conversation ID instead, but they still read the earlier messages and charge you for them.
deep: model-apis#The shape of a request | model-apis#What the server actually keeps
---
You tell a chatbot your name, and three messages later it still knows it. It seems to remember you. In fact the model remembers nothing. When it has answered, everything is forgotten, and the next request starts from zero. Such a service is called [[stateless]].

## Where the memory comes from

The program around the model keeps a list of everything that was said, and sends the **entire** list with each request. Every entry says who spoke, and what:

```python
from fake_api import answer

print(answer([{"role": "user", "content": "What is my name?"}]))
print(answer([
    {"role": "user", "content": "My name is Ada"},
    {"role": "assistant", "content": "Nice to meet you, Ada!"},
    {"role": "user", "content": "What is my name?"},
]))
```

```output
I don't know your name. You have not told me.
Your name is Ada.
```

The question is the same both times. Only the second request contains the information needed to answer it.

The roles are `user` for the person and `assistant` for the model. They take turns, and most providers reject a list that ends with the wrong one. Your own instructions to the model are the [[system-prompt]]. They are kept separately. Do not put secrets there, because people do get models to repeat it.

This also explains why long chats become slower and more expensive: each message sends all earlier ones again.

## A failed call must leave no trace

What if the call fails halfway? If you had already added the question to your list, it would stay there without an answer. So build the new list first, and store it only when the answer has arrived:

```python
messages = ["old"]
history = messages + ["new"]
print(messages, history)
```

```output
['old'] ['old', 'new']
```

`+` on lists makes a **new** list and leaves the old one as it was. `append` would change the original.

```predict
Q: You are in your tenth exchange, so there are nine questions and nine answers already. How many messages does the next request contain?
- 1, the new question >> Then the model would know nothing of what came before.
+ 19 >> Nine questions, nine answers and the new question. All of them are paid for, every time.
- 10, only the questions >> The model also needs its own answers, otherwise "make that shorter" refers to nothing.
```

```build
=== task
`send(text)` sends one message and returns the reply. `self.ask(messages)` calls the model.

1. Build the history: all earlier messages plus the new one with the role `user`.
2. Ask the model with the **whole** history.
3. Only then store the history, together with the reply as role `assistant`.

If the call raises an error, `self.messages` must be the same as before. The right order takes care of that by itself.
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

## What you have now

A chat that can follow a conversation. You also know what "memory" means in an AI product: somebody stored it and sent it along. If a user wants the bot to know tomorrow what they said today, that is a feature you have to build.

The next problem is one of feeling. A long answer takes many seconds, and the screen stays empty all that time.

```work Sade, product
"Users say it forgets what they told it yesterday. Isn't it [[stateless|the same AI]]?"
- "The model will learn it over time." >> It will not. Models do not change from being used.
+ "Every conversation starts empty. If we want yesterday, we must store it and send it along." >> That is a feature with a design: what to keep, for how long, and how the person can delete it. There is a project about it further on.
- "They should use the same browser tab." >> True today, and a sign that something is missing.
```
