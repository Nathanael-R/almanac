---
title: Steering: correct it or stop it while it works
stage: The parts that do the work
file: steering.py
gives: Corrections and a stop button that leave no mess
prod: If you press Stop while a tool is running, the conversation has a tool call with no result. Most model APIs will refuse the next request because of it. The user just sees "something went wrong", and it's hard to work out why.
deep: harness#Steering and stopping | ai-ux
---
The agent is on step six, and you notice that the report should be in French. Without a way to say so, you have only two options: wait until it has finished the wrong thing, or stop everything and start again. A good harness offers a third: say a sentence while it is working. This is called [[steering]].

## An inbox

You write at any moment, but the agent can only listen between two steps. So the messages wait in an inbox until the agent collects them. Collecting must also **empty** the inbox:

```python
inbox = ["in French, please"]

def take():
    news = list(inbox)
    inbox.clear()
    return news

print(take())
print(take())
```

```output
['in French, please']
[]
```

Without emptying, the agent would hear the same sentence before every step. And a stop button that is not reset would also stop the next task immediately.

## Stopping leaves a hole

Stopping is more difficult than it looks. Suppose the agent has just asked for a tool, and you press Stop. The conversation now ends with a question that has no answer:

```python
messages = [
    {"role": "user", "content": "Write the report"},
    {"role": "assistant", "content": "", "call": {"id": 1, "name": "sales_rows"}},
]
asked = [m["call"]["id"] for m in messages if "call" in m]
answered = {m["id"] for m in messages if m["role"] == "tool"}
print("without an answer:", [i for i in asked if i not in answered])
```

```output
without an answer: [1]
```

Most providers refuse a conversation like that. So you stop the agent, write "please go on", and get an error that nobody understands.

The solution is to **mend** the conversation. After each request without an answer, insert one that tells the truth: "Stopped by the user before it finished."

```predict
Q: Why should the inserted answer say that the user stopped it, and not simply "ok"?
- It makes no difference, any answer satisfies the provider >> The provider, yes. But the model reads it as well.
+ With "ok", the model believes that the tool has worked >> Later it would say that the mail was sent, although it never was.
- Because "ok" is too short >> There is no minimum length.
```

```build
=== task
1. `take` should empty the texts too, and not only reset the brake.
2. `mend` should add an answer right after each request that has none: `{"role": "tool", "id": ..., "content": "Stopped by the user before it finished."}`.
=== starter
class Inbox:
    def __init__(self):
        self.texts, self.stopped = [], False

    def say(self, text: str) -> None:
        self.texts.append(text)

    def stop(self) -> None:
        self.stopped = True

    def take(self) -> dict:
        news = {"stop": self.stopped, "texts": self.texts}
        self.stopped = False
        return news

def mend(messages: list[dict]) -> list[dict]:
    answered = {m["id"] for m in messages if m["role"] == "tool"}
    whole = []
    for m in messages:
        whole.append(m)
        if False:
            whole.append({"role": "tool", "id": m["call"]["id"], "content": "Stopped by the user before it finished."})
    return whole
=== lines
self.stopped = False :: The same correction is delivered again at every step.
if False: :: The request stays without an answer. The next call to the API fails.
=== check
Delivers once :: _twice() == [{"stop": False, "texts": ["in French"]}, {"stop": False, "texts": []}]
The brake works once :: _brake() == [True, False]
Mends the open end :: [m["role"] for m in mend([{"role": "user", "content": "x"}, _c(1)])] == ["user", "assistant", "tool"]
Right after its request :: [m.get("id") for m in mend([_c(1), {"role": "user", "content": "x"}])] == [None, 1, None]
Leaves whole ones alone :: mend([_c(1), {"role": "tool", "id": 1, "content": "ok"}]) == [_c(1), {"role": "tool", "id": 1, "content": "ok"}]
=== helpers
def _c(i): return {"role": "assistant", "content": "", "call": {"id": i, "name": "t", "args": {}}}
def _twice(): b = Inbox(); b.say("in French"); return [b.take(), b.take()]
def _brake(): b = Inbox(); b.stop(); return [b.take()["stop"], b.take()["stop"]]
=== hint
Collect all ids of tool messages first. Then walk through the messages and copy them into a new list.
=== solution
class Inbox:
    def __init__(self):
        self.texts, self.stopped = [], False

    def say(self, text: str) -> None:
        self.texts.append(text)

    def stop(self) -> None:
        self.stopped = True

    def take(self) -> dict:
        news = {"stop": self.stopped, "texts": self.texts}
        self.texts, self.stopped = [], False
        return news

def mend(messages: list[dict]) -> list[dict]:
    answered = {m["id"] for m in messages if m["role"] == "tool"}
    whole = []
    for m in messages:
        whole.append(m)
        if "call" in m and m["call"]["id"] not in answered:
            whole.append({"role": "tool", "id": m["call"]["id"], "content": "Stopped by the user before it finished."})
    return whole
```

## What you have now

A conversation in which you can have a say, and a brake that leaves nothing broken. If somebody reports that the chat "is dead after pressing stop", you know where to look.

Now you have six controls, and each works by itself. Next they come together.
