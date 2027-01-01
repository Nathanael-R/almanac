---
title: Compaction: shorten old tool results
stage: The parts that do the work
file: compacting.py
gives: Long tasks that stay affordable
prod: You'll see this called **context editing** or **compaction**. Changing old messages means the provider can't reuse its cache from that point on, so do it once in a while and cut a lot at a time.
deep: context-engineering#Tool results are context too | agent-loop#What it costs
---
An agent reads ten files, runs the tests five times, and has the solution after twenty steps. Remember that the model forgets everything after each answer, so every call sends the whole conversation again. The first file it read is therefore sent, and paid for, nineteen more times, although nobody needs it now.

```python
one_file = 3000
steps = 20
total = sum(one_file * step for step in range(1, steps + 1))
print(f"{total:,} tokens sent for {one_file * steps:,} tokens read")
```

```output
630,000 tokens sent for 60,000 tokens read
```

## What may be removed?

The simplest idea is to keep only the last few messages. It is a bad one. The first message contains the **task**. And a request for a tool without its result, or the other way round, is rejected by many providers.

So the structure stays, and only the **contents** of old, long tool results get shorter. In their place there is a note that also tells the model what to do if it needs the text again.

## Find the old ones

```python
roles = ["user", "assistant", "tool", "assistant", "tool", "assistant", "tool"]
spots = [i for i, role in enumerate(roles) if role == "tool"]
keep = 1
print("tool results at", spots, "-> old:", spots[:max(0, len(spots) - keep)])
```

```output
tool results at [2, 4, 6] -> old: [2, 4]
```

`max(0, ...)` is for the beginning, when there are fewer results than you want to keep.

## Change a copy

The original list should stay as it is. You can copy a dictionary and replace one entry in a single step:

```python
message = {"role": "tool", "content": "x" * 500}
short = {**message, "content": "[removed]"}
print(short, len(message["content"]))
```

```output
{'role': 'tool', 'content': '[removed]'} 500
```

```predict
Q: Why does the note say "Call the tool again if you need it"?
- It is only a polite phrase >> For the model, every sentence in the conversation is information.
+ The model must know that the content existed and how to get it back >> Without the note, it may believe that the file was empty, or invent what was in it.
- The provider requires it >> There is no such rule. It is there to help the model.
```

```build
=== task
`compact(messages, keep, long)` returns a new list. At the moment it throws away all but the last messages.

1. Find the positions of all messages with the role `tool`. All but the last `keep` are old.
2. If an old one is longer than `long` characters, replace its content with `[removed: N characters. Call the tool again if you need it.]`.
3. Everything else stays the same, and the original list is not changed.
=== starter
def compact(messages: list[dict], keep: int = 3, long: int = 200) -> list[dict]:
    return messages[-keep:]
=== lines
messages[-keep:] :: This throws away the task itself, and requests without their results, which many APIs reject. Keep the **structure**, shorten only the contents.
=== check
Old long results go :: compact(_m(), keep=1)[2]["content"].startswith("[removed: 500")
The newest stay :: compact(_m(), keep=1)[6]["content"] == "x" * 500
Short ones stay :: compact(_m(), keep=1)[4]["content"] == "ok"
Nothing else changes :: [m["role"] for m in compact(_m(), 1)] == [m["role"] for m in _m()] and compact(_m(), 1)[0] == _m()[0]
Leaves the original alone :: _original()
=== helpers
def _m():
    a = {"role": "assistant", "content": "read()"}
    return [{"role": "user", "content": "task" * 100}, a, {"role": "tool", "content": "x" * 500}, a, {"role": "tool", "content": "ok"}, a, {"role": "tool", "content": "x" * 500}]
def _original():
    m = _m(); compact(m, 1); return m == _m()
=== hint
Find the positions of tool messages, take all but the last `keep` as `old`. Build a new list, using `{**m, "content": note}` for the old and long ones.
=== solution
def compact(messages: list[dict], keep: int = 3, long: int = 200) -> list[dict]:
    spots = [i for i, m in enumerate(messages) if m["role"] == "tool"]
    old = set(spots[:max(0, len(spots) - keep)])
    return [{**m, "content": f"[removed: {len(m['content'])} characters. Call the tool again if you need it.]"}
            if i in old and len(m["content"]) > long else m for i, m in enumerate(messages)]
```

## What you have now

An agent that works on long tasks without becoming more expensive with every step. If you hear of **context editing** or **compaction**, this is what is meant.

Up to now the files were only in memory. The rest of the project lets the agent work in a real folder, very carefully.

```play What a long task costs
look :: Without compacting, each step sends everything again. Watch what twice the steps cost.
pick steps = 30:30 steps, 15:15 steps, 60:60 steps :: The task
pick result = 3000:A file, 200:A short line, 8000:A long log :: Each tool returns
===
import view
full = sum(1500 + i * result for i in range(steps))
short = sum(1500 + min(i, 3) * result + max(0, i - 3) * 20 for i in range(steps))
view.bars([("Keep everything", full / 1e6, f"${full * 3 / 1e6:.2f}", "bad"), ("Keep the last three", short / 1e6, f"${short * 3 / 1e6:.2f}", "good")], "Input cost of one task, at $3 per million tokens", top=full / 1e6)
view.say("Without caching. Prompt caching lowers both, and the gap stays.")
```

```work Kofi, backend
"Our [[agent]] solved the ticket, but it took 45 steps and two dollars. Bigger model?"
- "Yes, it needs fewer steps." >> Maybe. You would be guessing.
+ "Let me read the transcript first. Usually a tool returns too much, or an error doesn't say what to do." >> Ten minutes of reading beats a week of switching models. Look for repeated calls.
- "Set the limit to 10 steps." >> Then it fails cheaply. The limit is a seat belt, not a repair.
```
