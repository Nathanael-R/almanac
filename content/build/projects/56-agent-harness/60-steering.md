---
title: Say something while it works
stage: The parts that do the work
file: steering.py
gives: Corrections and a stop button that leave no mess
prod: If you press Stop while a tool is running, the conversation has a tool call with no result. Most model APIs will refuse the next request because of it. The user just sees "something went wrong", and it's hard to work out why.
deep: harness#Steering and stopping | ai-ux
---
You watch the agent and see it going the wrong way. Two things must work: adding a sentence without starting again ([[steering]]), and stopping at once.

Messages wait in an inbox until the agent is between two steps. Stopping needs care. The conversation may end in the middle: a tool was requested and never answered.

```build
=== task
`Inbox`: `say(text)` stores a message, `stop()` sets the brake, `take()` returns `{"stop", "texts"}` and empties both. `mend(messages)` returns a **new** list in which every assistant message with a `call` is followed by a `tool` message with the same `id`. Where it is missing, insert `{"role": "tool", "id": id, "content": "Stopped by the user before it finished."}` right after the request.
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
