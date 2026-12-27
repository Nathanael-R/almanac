---
title: Let people see and correct their memory
stage: The working program
file: cli.py
gives: A chat that remembers across days, with the memory open to its owner
prod: Under privacy laws like GDPR, letting users inspect, correct, and delete stored personal data is a legal requirement, not a nice-to-have. Exposing these controls directly in your UI also surfaces extraction bugs far faster than internal testing alone.
deep: memory | privacy-and-governance | ai-ux
---
An assistant that silently remembers things behind a closed curtain quickly loses user trust, especially the first time it repeats an outdated city or misheard preference. Every product with persistent memory needs three transparent escape hatches built in from day one: **show** what is stored, **explain** where a fact came from, and **forget** one item or wipe the slate clean.

Here we wire those controls right into the chat loop with `/memory`, `/why KEY`, and `/forget KEY` (or `/forget all`), plus a subtle `(remembered: ...)` confirmation whenever a normal turn saves new facts. Catching typos like `/memroy` explicitly (instead of forwarding them to the model) keeps the interface predictable and trustworthy.

```build
=== task
`command(assistant, user, line, day)` returns the text to show. `/memory` lists the current facts with the day they were last confirmed. `/why KEY` shows its history. `/forget KEY` and `/forget all` delete, and say so. An unknown command is named. Anything else is a turn: the reply, plus a line `(remembered: ...)` when something was saved.
=== starter
import time
from friend import reply
from memorydb import MemoryDB
from remembering import Assistant
from talk import find_facts

def command(assistant, user: str, line: str, day: int) -> str:
    word, _, key = line.strip().partition(" ")
    if word == "/memory":
        facts = assistant.db.current(user)
        return "\n".join(f"{f['key']}: {f['value']} (day {f['seen']})" for f in facts) or "I remember nothing about you."
    if word == "/why" and key:
        rows = assistant.db.history(user, key)
        return "\n".join(f"{r['value']}: you told me on day {r['day']}" + (f", until day {r['until']}" if r["until"] is not None else "") for r in rows) or f"I know nothing about {key}."
    if word == "/forget" and key:
        assistant.db.forget(user, key)
        return "Deleted, including its history."
    if False:
        return f"I don't know {word}. Try /memory, /why KEY, /forget KEY or /forget all."
    out = assistant.turn(user, line, day)
    note = f"\n(remembered: {', '.join(k for k, _ in out['saved'])})" if out["saved"] else ""
    return out["reply"] + note

def main(argv: list[str]) -> int:
    assistant = Assistant(MemoryDB("memory.db"), reply, find_facts)
    user = argv[0] if argv else "me"
    print("Talk to me. /memory shows what I know. Ctrl+C ends.")
    try:
        while True:
            line = input("> ")
            if line.strip():
                print(command(assistant, user, line, int(time.time() // 86400)))
    except (EOFError, KeyboardInterrupt):
        return 0
=== lines
assistant.db.forget(user, key) :: `/forget all` looks for a fact called "all", finds none, and says it is done.
if False: :: `/memroy` goes to the model, which answers something friendly.
=== check
Shows the memory :: "city: Accra (day 20)" in _do("I live in Lagos.", "I moved to Accra", "/memory")[-1]
Explains it :: _do("I live in Lagos.", "I moved to Accra", "/why city")[-1].index("Lagos") < _do("I live in Lagos.", "I moved to Accra", "/why city")[-1].index("Accra")
Forgets one thing :: _do("I live in Lagos.", "/forget city", "/memory")[-1] == "I remember nothing about you."
Forgets all :: _do("Hi, I'm Amara and I live in Lagos.", "/forget all", "/memory")[-1] == "I remember nothing about you."
Says when it saves :: "(remembered: city)" in _do("I live in Lagos.")[0]
A typo is named :: "/memroy" in _do("/memroy")[0]
=== helpers
def _do(*ls): a = Assistant(MemoryDB(), reply, find_facts); return [command(a, "u", l, d) for d, l in zip((1, 20, 21, 22), ls)]
=== hint
`line.split(maxsplit=1)` separates the command from its word.
=== solution
import time
from friend import reply
from memorydb import MemoryDB
from remembering import Assistant
from talk import find_facts

def command(assistant, user: str, line: str, day: int) -> str:
    word, _, key = line.strip().partition(" ")
    if word == "/memory":
        facts = assistant.db.current(user)
        return "\n".join(f"{f['key']}: {f['value']} (day {f['seen']})" for f in facts) or "I remember nothing about you."
    if word == "/why" and key:
        rows = assistant.db.history(user, key)
        return "\n".join(f"{r['value']}: you told me on day {r['day']}" + (f", until day {r['until']}" if r["until"] is not None else "") for r in rows) or f"I know nothing about {key}."
    if word == "/forget" and key:
        assistant.db.forget(user, None if key == "all" else key)
        return "Deleted, including its history."
    if line.startswith("/"):
        return f"I don't know {word}. Try /memory, /why KEY, /forget KEY or /forget all."
    out = assistant.turn(user, line, day)
    note = f"\n(remembered: {', '.join(k for k, _ in out['saved'])})" if out["saved"] else ""
    return out["reply"] + note

def main(argv: list[str]) -> int:
    assistant = Assistant(MemoryDB("memory.db"), reply, find_facts)
    user = argv[0] if argv else "me"
    print("Talk to me. /memory shows what I know. Ctrl+C ends.")
    try:
        while True:
            line = input("> ")
            if line.strip():
                print(command(assistant, user, line, int(time.time() // 86400)))
    except (EOFError, KeyboardInterrupt):
        return 0
```
