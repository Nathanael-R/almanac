---
title: Keep the history small
stage: The parts that do the work
file: compacting.py
gives: Long tasks that stay affordable
prod: Teams call this **context editing** or **compaction**. Because rewriting earlier messages invalidates the provider's prompt cache from that point onward, compact occasionally in meaningful chunks rather than nibbling away on every single turn.
deep: context-engineering#Tool results are context too | agent-loop#What it costs
---
Watch a coding agent work through a real bug and you will quickly see where the token bill goes. By step twenty, the agent has read ten files and run the test suite five times, and because every model call resends the whole transcript, those huge, stale file dumps get re-billed on every single step even after the agent has moved on.

The simplest, cheapest fix is to leave the conversation structure intact (never deleting the original task or breaking assistant-and-tool message pairs) while swapping **old, bulky tool outputs** for a short placeholder note. Keep the last few tool results untouched so the agent has full detail on its current work, and remind it that it can always call the tool again if it needs an older file back.

```build
=== task
Replace the content of `tool` messages longer than `long` with `[removed: N characters. Call the tool again if you need it.]`, except the newest `keep` tool messages. Do not change the original list.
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
