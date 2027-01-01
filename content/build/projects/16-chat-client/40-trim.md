---
title: Shorten long conversations without losing the thread
stage: The parts that do the work
file: trimming.py
gives: Long chats that keep the important parts
prod: You'll hear this called **truncation**, **compaction** or a **sliding window**. It's what a coding assistant is doing when it says it's compacting the conversation. If it then forgets something you told it earlier, that detail was probably cut here.
deep: context-engineering#Long conversations and agents | context-engineering#What a summary must keep
---
You send the whole conversation each time, so every message makes the request longer. Sooner or later it exceeds the [[context-window]], and the provider refuses it. That happens to your most active users, in the middle of their work.

## Why "keep the last four" is not good enough

- Four short messages waste most of the space, and four very long ones may still be too many. So measure the **size**, not the number.
- The oldest messages may contain what matters most, such as the order number. If you drop them, replace them with a **summary**.
- The list must still make sense. After the cut, users and assistant must take turns, beginning with a user.

## The shape of the result

The summary becomes a message with the role `user`, and it stands first. Then the next one has to be from the assistant:

| Before | After |
|---|---|
| user 1 | user: "summary of messages 1 to 3" |
| assistant 1 | |
| user 2 | |
| assistant 2 | assistant 2 |
| user 3 | user 3 |

So you may only cut **directly before an assistant message**.

To keep as much as possible, try the earliest cut first. If the result is still too long, try the next one:

```python
sizes = [5, 3, 4, 6, 2]
summary = 1
for i in range(1, len(sizes)):
    total = summary + sum(sizes[i:])
    print(f"cut at {i}: {total}", "fits" if total <= 10 else "too long")
```

```output
cut at 1: 16 too long
cut at 2: 13 too long
cut at 3: 9 fits
cut at 4: 3 fits
```

The summary takes up space as well, so it is counted.

In the code, `size` and `summarise` are again functions that are passed in. In a real program, `summarise` would ask a model.

```predict
Q: Which positions `i` are allowed as cuts, if `messages[i:]` is what you keep after the summary?
- Every position >> If you keep a user message right after the summary, there are two user messages in a row.
+ Only those where `messages[i]` is from the assistant >> The summary is a user message, so an assistant message has to follow.
- Only the middle of the conversation >> That says nothing about whether the result fits.
```

```build
=== task
`trim(messages, limit, size, summarise)` returns a list whose total size is at most `limit`.

1. If everything fits, return the messages unchanged.
2. Try each cut `i` from 1 upwards. Skip it if `messages[i]` is not from the assistant.
3. Build the shorter list: one user message with `summarise(messages[:i])`, followed by `messages[i:]`. Return it if it fits.
4. If nothing fits, return only the last message.
=== starter
def trim(messages: list[dict], limit: int, size, summarise) -> list[dict]:
    return messages[-4:]
=== lines
messages[-4:] :: The last four, whatever their size. Replace this with a search for the earliest cut that fits.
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

## What you have now

Conversations can be as long as they like, and the newest messages always stay word for word. A summary loses details, though. If a coding assistant tells you that it is "compacting the conversation" and then forgets something you said, the detail was lost at this point.

All four parts work on their own. The rest of the project puts them together, beginning with a conversation that is still there tomorrow.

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
