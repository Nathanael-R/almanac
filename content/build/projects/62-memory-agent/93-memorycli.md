---
title: Let people see and correct their memory
stage: The working program
file: cli.py
gives: A chat that remembers across days, with the memory open to its owner
prod: Under laws like GDPR, people have the right to see, correct and delete what you've stored about them. If you put that in the app, they'll also tell you when it remembered something wrong.
deep: memory | privacy-and-governance | ai-ux
---
An assistant that silently collects things quickly loses trust, at the latest when it repeats something wrong. So every product with a memory needs three ways in for its users: **see** what is stored, **understand** where it came from, and **delete** it. In many countries, the law demands this as well.

In your chat, these are commands that begin with a slash:

| Command | What it does |
|---|---|
| `/memory` | shows the current facts |
| `/why city` | shows how this fact came about |
| `/forget city` | deletes one fact, with its history |
| `/forget all` | deletes everything |

## Take a line apart

`partition(" ")` cuts at the first space, and also works if there is none:

```python
for line in ["/why city", "/memory", "I live in Accra"]:
    word, _, rest = line.partition(" ")
    print(repr(word), repr(rest), "| command:", line.startswith("/"))
```

```output
'/why' 'city' | command: True
'/memory' '' | command: True
'I' 'live in Accra' | command: False
```

## Do not guess with typing mistakes

What happens with `/forgte all`? If you send everything that is not a known command to the model, it answers something friendly like "Good to know." The person believes that everything has been deleted. So say clearly that this command does not exist, and name those that do.

And say something when it works, too. If a normal message has led to a new memory, add a line, such as `(remembered: city)`. Then a mistake is noticed at once:

```python
saved = [("name", "Amara"), ("city", "Lagos")]
print(f"(remembered: {', '.join(k for k, _ in saved)})")
```

```output
(remembered: name, city)
```

```predict
Q: Somebody types `/forget all`. Your program looks for a fact with the name "all", finds none, deletes nothing, and says "Deleted". How bad is that?
- Not bad, it is only a small mistake >> The person trusts this sentence.
+ Very bad: it claims something that did not happen >> With deleting, a false "done" is worse than an error message. An error would be noticed.
- Good, because nothing is lost >> For the person, this was the point of it.
```

```build
=== task
`command` handles the slash commands and normal messages. Two things are missing:

1. `/forget all` must delete everything about this user. `assistant.db.forget(user, None)` does that.
2. A line that begins with `/` but is not a known command must not go to the model.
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

## What you have built

An assistant with a memory that you can trust. It keeps facts and not conversations, knows what used to be true, chooses what fits, and refuses orders from strangers. And it belongs to the person it is about.

Download the project and run `python run.py`. Tell it something, stop it, start it again tomorrow, and ask.

This assistant can only talk. In the next project, **A support agent that can give money back**, words lead to real actions. Then a mistake costs real money.
