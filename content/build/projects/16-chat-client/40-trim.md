---
title: When the conversation gets too long
stage: The parts that do the work
file: trimming.py
gives: Long chats that keep the important parts
prod: In production this shows up as **truncation**, **compaction**, or a **sliding window**. It is what coding assistants are doing when they say they are compacting the conversation, and any detail dropped here is why the model suddenly "forgets" an earlier constraint.
deep: context-engineering#Long conversations and agents | context-engineering#What a summary must keep
---
Because you resend the entire chat on every turn, a lively conversation grows steadily until it runs straight into the [[context-window]] ceiling. At that point something has to give, and ignoring the limit simply chooses an API crash for your user right when they are deepest into a task.

Cutting the oldest messages sounds obvious, yet naive slicing creates two subtle traps. Drop everything older than four turns and you throw away crucial facts like the customer's order number; slice at an arbitrary message index and you might leave an assistant reply first, which many APIs reject. Instead, you summarise what gets dropped into one compact opening user message and keep as many recent turns as still fit.

```build
=== task
Keep the newest messages that fit in `limit`, counting with `size`. The result must start with a **user** message. If anything was dropped, put one user message in front with `summarise(dropped)`, and count it too.
=== starter
def trim(messages: list[dict], limit: int, size, summarise) -> list[dict]:
    return messages[-4:]
=== lines
messages[-4:] :: Four short messages waste the space, four long ones still overflow. Count size, not messages. And index -4 may be an assistant message, which many APIs refuse as the first one.
=== check
Short chats stay whole :: trim(_chat(3), 1000, _size, _sum) == _chat(3)
Fits the limit :: sum(_size(m) for m in trim(_chat(20), 60, _size, _sum)) <= 60
Keeps the newest :: trim(_chat(20), 60, _size, _sum)[-1] == _chat(20)[-1]
Starts with the user :: trim(_chat(20), 60, _size, _sum)[0]["role"] == "user" and trim(_chat(20), 60, _size, _sum)[1]["role"] == "assistant" :: The summary is a user message, so the next must be the assistant's.
Says what was dropped :: "summary of" in trim(_chat(20), 60, _size, _sum)[0]["content"]
=== helpers
def _chat(n): return [{"role": "user" if i % 2 == 0 else "assistant", "content": f"message {i:02d}"} for i in range(n)]
def _size(m): return len(m["content"])
def _sum(dropped): return f"summary of {len(dropped)}"
=== hint
Try cut points `i` from 1 upwards. For each one where `messages[i]` is an assistant message, build `[summary] + messages[i:]` and return the first that fits.
=== solution
def trim(messages: list[dict], limit: int, size, summarise) -> list[dict]:
    if sum(size(m) for m in messages) <= limit:
        return messages
    for i in range(1, len(messages)):
        if messages[i]["role"] != "assistant":
            continue
        shorter = [{"role": "user", "content": summarise(messages[:i])}] + messages[i:]
        if sum(size(m) for m in shorter) <= limit:
            return shorter
    return messages[-1:]
```

```play What does the model still know?
look :: When something is lost, check what: the oldest talk, never the instructions.
pick limit = 160:Tight, 60:Almost none, 400:Plenty :: Space for the history
===
from trimming import trim
import view
said = ["My order is 4471.", "Thanks, I see it.", "It arrived broken.", "Sorry about that. A photo?", "Here it is.", "Received.", "I would like a refund.", "To the same card?", "Yes please.", "Which order was it again?"]
ms = [{"role": "user" if i % 2 == 0 else "assistant", "content": t} for i, t in enumerate(said)]
out = trim(ms, limit, lambda m: len(m["content"]), lambda d: "Earlier: " + "; ".join(m["content"] for m in d if any(c.isdigit() for c in m["content"])))
for m in out: view.message("You" if m["role"] == "user" else "Model", m["content"])
knows = any("4471" in m["content"] for m in out)
view.say("It can still answer: the order number survived." if knows else "The order number is gone. It will have to ask.", "good" if knows else "bad")
```
